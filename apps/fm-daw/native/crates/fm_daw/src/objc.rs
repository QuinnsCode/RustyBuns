//! The few Objective-C runtime calls the hosts make (macOS): a class, a selector and `send!` to message an object.
//! Hand-written, as the engine keeps no dependencies. Our editor window (`clap::gui::window`) and an Audio Unit's
//! Cocoa view (`au::gui`) both go through here.

use std::ffi::{c_char, c_void, CStr};

pub type Id = *mut c_void;

#[link(name = "objc")]
extern "C" {
    fn objc_getClass(name: *const c_char) -> Id;
    fn sel_registerName(name: *const c_char) -> Id;
    pub fn objc_msgSend();
    #[cfg(target_arch = "x86_64")]
    pub fn objc_msgSend_stret();
    fn objc_autoreleasePoolPush() -> *mut c_void;
    fn objc_autoreleasePoolPop(pool: *mut c_void);
}

pub unsafe fn sel(n: &CStr) -> Id { sel_registerName(n.as_ptr()) }
pub unsafe fn cls(n: &CStr) -> Id { objc_getClass(n.as_ptr()) }

/// `send!(obj, c"selector:", arg => Type ; Return)`: one message, typed at the call.
macro_rules! send {
    ($obj:expr, $sel:literal $(, $arg:expr => $ty:ty)* ; $ret:ty) => {{
        let f: unsafe extern "C" fn($crate::objc::Id, $crate::objc::Id $(, $ty)*) -> $ret =
            std::mem::transmute($crate::objc::objc_msgSend as unsafe extern "C" fn());
        f($obj, $crate::objc::sel($sel) $(, $arg)*)
    }};
}
pub(crate) use send;

#[repr(C)]
#[derive(Clone, Copy, Default, Debug, PartialEq)]
pub struct Size { pub w: f64, pub h: f64 }
#[repr(C)]
#[derive(Clone, Copy, Default, Debug, PartialEq)]
pub struct Rect { pub x: f64, pub y: f64, pub size: Size }

/// A view's `frame`: an NSRect comes back through a hidden pointer on Intel, in registers on Apple silicon.
pub unsafe fn frame(view: Id) -> Rect {
    #[cfg(target_arch = "x86_64")]
    {
        let mut r = Rect::default();
        let f: unsafe extern "C" fn(*mut Rect, Id, Id) = std::mem::transmute(objc_msgSend_stret as unsafe extern "C" fn());
        f(&mut r, view, sel(c"frame"));
        r
    }
    #[cfg(not(target_arch = "x86_64"))]
    { send!(view, c"frame"; Rect) }
}

/// Runs `f` inside an autorelease pool, so what AppKit autoreleases on a thread without one is let go.
pub fn pool<T>(f: impl FnOnce() -> T) -> T {
    unsafe {
        let p = objc_autoreleasePoolPush();
        let r = f();
        objc_autoreleasePoolPop(p);
        r
    }
}
