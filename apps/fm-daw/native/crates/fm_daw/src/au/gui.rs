//! An Audio Unit's own editor (macOS, #5741), held in a window of ours as an embed-only CLAP's is (`clap::gui`).
//!
//! An AUv2 names its editor through `kAudioUnitProperty_CocoaUI`: a bundle and a view factory class in it. The
//! factory makes an NSView for the unit, which goes in our window. Knobs turned there reach the unit through
//! `AUParameterSet`, which tells every listener: ours, an `AUEventListener` on the main thread's run loop, keeps each
//! move for [`Plugin::take_changes`] so the desk's sliders follow.
//!
//! An AUv3 has no view factory: asked through `kAudioUnitProperty_RequestViewController` (the v2 face of
//! `AUAudioUnit requestViewController:`), it hands a view controller to a block, on the main thread, and the
//! controller's view goes in the same window. Its knobs come back through the same listener (a v3 unit is bridged as
//! a v2 one). An AU with neither says so plainly, and one whose controller doesn't come within [`START_TIMEOUT`] says
//! that.

use super::host::*;
use crate::clap::gui::{window, Kind};
use crate::clap::keep_change;
use crate::objc::{self, cls, send, Block, Id, Size};
use std::ffi::{c_void, CString};
use std::sync::Mutex;

/// `kAudioUnitProperty_CocoaUI`.
const PROP_COCOA_UI: u32 = 31;
/// `kAudioUnitProperty_RequestViewController`.
const PROP_REQUEST_VIEW_CONTROLLER: u32 = 56;
/// `kAudioUnitEvent_ParameterValueChange`.
const EVENT_PARAM_VALUE: u32 = 0;

#[repr(C)]
pub(super) struct AuParam { unit: AudioUnit, id: u32, scope: u32, elem: u32 }
#[repr(C)]
struct AuEvent { kind: u32, param: AuParam }

type ListenerProc = unsafe extern "C" fn(*mut c_void, *mut c_void, *const AuEvent, u64, f32);

#[link(name = "AudioToolbox", kind = "framework")]
extern "C" {
    fn AUEventListenerCreate(
        proc_: ListenerProc, user: *mut c_void, run_loop: *mut c_void, mode: CFStringRef, interval: f32, granularity: f32,
        out: *mut *mut c_void,
    ) -> OSStatus;
    fn AUEventListenerAddEventType(listener: *mut c_void, object: *mut c_void, event: *const AuEvent) -> OSStatus;
    pub(super) fn AUListenerDispose(listener: *mut c_void) -> OSStatus;
}

#[link(name = "CoreFoundation", kind = "framework")]
extern "C" {
    static kCFRunLoopDefaultMode: CFStringRef;
    fn CFRunLoopGetCurrent() -> *mut c_void;
    fn CFRunLoopRunInMode(mode: CFStringRef, seconds: f64, return_after_source: u8) -> i32;
}

/// Hands this thread's waiting AU notifications to our listener (the app's own loop is Bun's, not a run loop).
pub(super) fn run_loop(seconds: f64) { unsafe { CFRunLoopRunInMode(kCFRunLoopDefaultMode, seconds, 0); } }

/// A parameter on the unit's global scope, as `AUParameterSet` and the listener name one.
pub(super) fn param(unit: AudioUnit, id: u32) -> AuParam { AuParam { unit, id, scope: GLOBAL, elem: 0 } }

/// Keeps a knob turned in the editor; `user` is the plugin's boxed change list.
unsafe extern "C" fn heard(user: *mut c_void, _: *mut c_void, event: *const AuEvent, _: u64, value: f32) {
    let (Some(changes), Some(e)) = ((user as *const Mutex<Vec<(u32, f64)>>).as_ref(), event.as_ref()) else { return };
    if e.kind != EVENT_PARAM_VALUE { return; }
    if let Ok(mut c) = changes.lock() { keep_change(&mut c, e.param.id, value as f64); }
}

/// An open editor: the unit's view and an AUv3's controller of it (null for an AUv2; both ours to release), the
/// window holding it, and the listener for its knobs.
pub struct Editor {
    view: Id,
    controller: Id,
    size: Size,
    window: window::Window,
    listener: *mut c_void,
}

/// Lets a view (and the controller behind it, if any) go.
unsafe fn release(view: Id, controller: Id) {
    objc::pool(|| {
        let _: () = send!(view, c"removeFromSuperview"; ());
        let _: () = send!(view, c"release"; ());
        if !controller.is_null() { let _: () = send!(controller, c"release"; ()); }
    });
}

impl Drop for Editor {
    fn drop(&mut self) {
        unsafe {
            if !self.listener.is_null() { AUListenerDispose(self.listener); }
            release(self.view, self.controller);
        }
    }
}

/// The bundle URL and factory class name `kAudioUnitProperty_CocoaUI` gives (both ours to release), or None.
unsafe fn cocoa_ui(unit: AudioUnit) -> Option<(CFStringRef, CFStringRef)> {
    let (mut size, mut w) = (0u32, 0u8);
    let word = std::mem::size_of::<usize>() as u32;
    if AudioUnitGetPropertyInfo(unit, PROP_COCOA_UI, GLOBAL, 0, &mut size, &mut w) != 0 || size < 2 * word { return None; }
    let mut info = vec![0usize; (size / word).min(64) as usize];
    let mut got = info.len() as u32 * word;
    if AudioUnitGetProperty(unit, PROP_COCOA_UI, GLOBAL, 0, info.as_mut_ptr() as *mut c_void, &mut got) != 0 { return None; }
    let (url, class) = (info[0] as CFStringRef, info[1] as CFStringRef);
    // only the first factory class is used; let any others go
    for &other in info.iter().take((got / word) as usize).skip(2) { if other != 0 { CFRelease(other as CFStringRef); } }
    if url.is_null() || class.is_null() {
        if !url.is_null() { CFRelease(url); }
        if !class.is_null() { CFRelease(class); }
        return None;
    }
    Some((url, class))
}

/// The view the unit's factory makes, retained, or why not.
unsafe fn make_view(unit: AudioUnit, name: &str) -> Result<Id, String> {
    let (url, class) = cocoa_ui(unit).ok_or_else(|| format!("{name} has no editor of its own"))?;
    // AppKit, for the view, before the factory's bundle (which links it) is loaded
    crate::clap::dl::open(c"/System/Library/Frameworks/AppKit.framework/AppKit");
    let view = objc::pool(|| {
        let bundle: Id = send!(cls(c"NSBundle"), c"bundleWithURL:", url as Id => Id; Id);
        if bundle.is_null() { return None; }
        let factory_class: Id = send!(bundle, c"classNamed:", class as Id => Id; Id);
        if factory_class.is_null() { return None; }
        let factory: Id = send!(factory_class, c"alloc"; Id);
        let factory: Id = send!(factory, c"init"; Id);
        if factory.is_null() { return None; }
        let view: Id = send!(factory, c"uiViewForAudioUnit:withSize:", unit => AudioUnit, Size { w: 640.0, h: 400.0 } => Size; Id);
        if !view.is_null() { let _: Id = send!(view, c"retain"; Id); }
        let _: () = send!(factory, c"release"; ());
        (!view.is_null()).then_some(view)
    });
    CFRelease(url);
    CFRelease(class);
    view.ok_or_else(|| format!("{name}'s editor couldn't be made"))
}

/// Whether the unit names an AUv2 Cocoa view.
unsafe fn has_cocoa_ui(unit: AudioUnit) -> bool {
    let Some((url, class)) = cocoa_ui(unit) else { return false };
    CFRelease(url);
    CFRelease(class);
    true
}

/// The block `kAudioUnitProperty_RequestViewController` answers through: the controller, kept (retained), or null.
/// One that comes after the desk gave up is let go.
unsafe extern "C" fn got_controller(block: *const Block, controller: Id) {
    if !controller.is_null() { let _: Id = send!(controller, c"retain"; Id); }
    if let Some(late) = Answer::put((*block).ctx, controller) {
        if !late.is_null() { let _: () = send!(late, c"release"; ()); }
    }
}

/// An AUv3's view controller and its view (both retained, ours to release), or why not. Main thread: the unit
/// answers on the main queue, and AppKit makes the view.
unsafe fn v3_view(unit: AudioUnit, name: &str) -> Result<(Id, Id), String> {
    crate::clap::dl::open(c"/System/Library/Frameworks/AppKit.framework/AppKit");
    let (answer, ctx) = Answer::<Id>::new();
    let block = Block::new(got_controller as *const c_void, ctx);
    let ptr: *const Block = &block;
    let word = std::mem::size_of::<*const Block>() as u32;
    let s = AudioUnitSetProperty(unit, PROP_REQUEST_VIEW_CONTROLLER, GLOBAL, 0, &ptr as *const *const Block as *const c_void, word);
    if s != 0 { return Err(format!("{name} has no editor of its own")); }
    let controller = answer.wait(START_TIMEOUT)
        .ok_or_else(|| format!("{name}'s editor didn't come within {} seconds", START_TIMEOUT.as_secs()))?;
    if controller.is_null() { return Err(format!("{name} has no editor of its own")); }
    let view = objc::pool(|| {
        let view: Id = send!(controller, c"view"; Id);
        if view.is_null() { return view; }
        let _: Id = send!(view, c"retain"; Id);
        // a view that hasn't laid itself out yet takes the size its controller asks for
        let wants: Size = send!(controller, c"preferredContentSize"; Size);
        if objc::frame(view).size.w < 1.0 && wants.w >= 1.0 && wants.h >= 1.0 { let _: () = send!(view, c"setFrameSize:", wants => Size; ()); }
        view
    });
    if view.is_null() {
        let _: () = send!(controller, c"release"; ());
        return Err(format!("{name}'s editor couldn't be made"));
    }
    Ok((controller, view))
}

/// The view's size now, or a usable one when it says none.
unsafe fn view_size(view: Id) -> Size {
    let s = objc::frame(view).size;
    if s.w >= 1.0 && s.h >= 1.0 { s } else { Size { w: 640.0, h: 400.0 } }
}

impl Plugin {
    /// How its editor opens here: inside a window of ours when it names a Cocoa view or is an AUv3 (which may hand
    /// a view controller); None when it's neither.
    pub fn editor_kind(&self) -> Option<Kind> {
        if !self.bundle.v3 && !unsafe { has_cocoa_ui(self.unit) } { return None; }
        window::CAN.then_some(Kind::Window)
    }

    pub fn editor_open(&self) -> bool { self.editor.is_some() }

    /// Opens the editor titled `title` (or brings it forward if it's open); `Err` says why it won't.
    pub fn open_editor(&mut self, title: &str) -> Result<(), String> {
        if let Some(e) = &self.editor { e.window.show(); return Ok(()); }
        if !window::CAN { return Err(format!("{}'s editor opens on macOS", self.name)); }
        if !window::on_main_thread() { return Err("an editor opens from the app's main thread".into()); }
        // an AUv2's Cocoa view as before; an AUv3 without one asks for its view controller
        let (controller, view) = unsafe {
            if self.bundle.v3 && !has_cocoa_ui(self.unit) { v3_view(self.unit, &self.name)? }
            else { (std::ptr::null_mut(), make_view(self.unit, &self.name)?) }
        };
        let size = unsafe { view_size(view) };
        let ctitle = CString::new(title.replace('\0', "")).unwrap_or_default();
        let (w, h) = ((size.w as u32).min(8192), (size.h as u32).min(8192));
        let Some(window) = window::Window::new(&ctitle, w, h, false) else {
            unsafe { release(view, controller) };
            return Err("couldn't make a window for the editor".into());
        };
        window.hold(view);
        window.show();
        let listener = unsafe { self.listen() };
        self.editor = Some(Editor { view, controller, size, window, listener });
        Ok(())
    }

    /// An `AUEventListener` on this thread's run loop for every parameter the unit lists; null if it won't make one.
    pub(super) unsafe fn listen(&self) -> *mut c_void {
        let mut l: *mut c_void = std::ptr::null_mut();
        let user = &*self.changes as *const Mutex<Vec<(u32, f64)>> as *mut c_void;
        if AUEventListenerCreate(heard, user, CFRunLoopGetCurrent(), kCFRunLoopDefaultMode, 0.02, 0.02, &mut l) != 0 { return std::ptr::null_mut(); }
        for r in &self.ranges {
            let e = AuEvent { kind: EVENT_PARAM_VALUE, param: param(self.unit, r.id) };
            AUEventListenerAddEventType(l, std::ptr::null_mut(), &e);
        }
        l
    }

    /// Closes the editor, if open: the listener, then the view, then our window.
    pub fn close_editor(&mut self) { self.editor = None; }

    /// Runs the window's events and hands the listener what's waiting. Main thread only. True while the editor is open.
    pub fn pump(&mut self) -> bool {
        if self.editor.is_none() { return false; }
        window::pump_events();
        run_loop(0.0);
        let Some(e) = &mut self.editor else { return false };
        if !e.window.visible() { self.close_editor(); return false; }
        // a view that grows or shrinks itself takes the window with it
        let now = unsafe { view_size(e.view) };
        if now != e.size {
            e.size = now;
            e.window.set_size((now.w as u32).min(8192), (now.h as u32).min(8192));
        }
        true
    }

    /// The parameter moves made in its editor since the last call (last value per parameter), as `[{"id","value"}]`.
    pub fn take_changes(&mut self, cap: usize) -> String {
        match self.changes.lock() { Ok(mut c) => crate::clap::take_changes(&mut c, cap), Err(_) => "[]".into() }
    }

}
