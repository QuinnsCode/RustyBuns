//! An Audio Unit's own editor (macOS, #5741), held in a window of ours as an embed-only CLAP's is (`clap::gui`).
//!
//! An AUv2 names its editor through `kAudioUnitProperty_CocoaUI`: a bundle and a view factory class in it. The
//! factory makes an NSView for the unit, which goes in our window. Knobs turned there reach the unit through
//! `AUParameterSet`, which tells every listener: ours, an `AUEventListener` on the main thread's run loop, keeps each
//! move for [`Plugin::take_changes`] so the desk's sliders follow. An AU with no Cocoa view says so plainly. AUv3
//! view controllers and a timeout on starting one are left to a follow-up.

use super::host::*;
use crate::clap::gui::{window, Kind};
use crate::clap::keep_change;
use crate::objc::{self, cls, send, Id, Size};
use std::ffi::{c_void, CString};
use std::sync::Mutex;

/// `kAudioUnitProperty_CocoaUI`.
const PROP_COCOA_UI: u32 = 31;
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
    fn AUListenerDispose(listener: *mut c_void) -> OSStatus;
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

/// An open editor: the unit's view (ours to release), the window holding it, and the listener for its knobs.
pub struct Editor {
    view: Id,
    size: Size,
    window: window::Window,
    listener: *mut c_void,
}

impl Drop for Editor {
    fn drop(&mut self) {
        unsafe {
            if !self.listener.is_null() { AUListenerDispose(self.listener); }
            objc::pool(|| {
                let _: () = send!(self.view, c"removeFromSuperview"; ());
                let _: () = send!(self.view, c"release"; ());
            });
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

/// The view's size now, or a usable one when it says none.
unsafe fn view_size(view: Id) -> Size {
    let s = objc::frame(view).size;
    if s.w >= 1.0 && s.h >= 1.0 { s } else { Size { w: 640.0, h: 400.0 } }
}

impl Plugin {
    /// How its editor opens here: inside a window of ours when it names a Cocoa view; None when it has none.
    pub fn editor_kind(&self) -> Option<Kind> {
        let ui = unsafe { cocoa_ui(self.unit) };
        let (url, class) = ui?;
        unsafe { CFRelease(url); CFRelease(class); }
        window::CAN.then_some(Kind::Window)
    }

    pub fn editor_open(&self) -> bool { self.editor.is_some() }

    /// Opens the editor titled `title` (or brings it forward if it's open); `Err` says why it won't.
    pub fn open_editor(&mut self, title: &str) -> Result<(), String> {
        if let Some(e) = &self.editor { e.window.show(); return Ok(()); }
        if !window::CAN { return Err(format!("{}'s editor opens on macOS", self.name)); }
        if !window::on_main_thread() { return Err("an editor opens from the app's main thread".into()); }
        let view = unsafe { make_view(self.unit, &self.name)? };
        let size = unsafe { view_size(view) };
        let ctitle = CString::new(title.replace('\0', "")).unwrap_or_default();
        let (w, h) = ((size.w as u32).min(8192), (size.h as u32).min(8192));
        let Some(window) = window::Window::new(&ctitle, w, h, false) else {
            unsafe { let _: () = send!(view, c"release"; ()); }
            return Err("couldn't make a window for the editor".into());
        };
        window.hold(view);
        window.show();
        let listener = unsafe { self.listen() };
        self.editor = Some(Editor { view, size, window, listener });
        Ok(())
    }

    /// An `AUEventListener` on this thread's run loop for every parameter the unit lists; null if it won't make one.
    unsafe fn listen(&self) -> *mut c_void {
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

    #[cfg(test)]
    pub(super) fn editor_size(&self) -> Option<(f64, f64)> { self.editor.as_ref().map(|e| (e.size.w, e.size.h)) }
}
