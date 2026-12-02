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

extern "C" {
    static _NSConcreteStackBlock: [*const c_void; 32];
}

#[repr(C)]
pub struct BlockDesc { reserved: usize, size: usize }
static BLOCK_DESC: BlockDesc = BlockDesc { reserved: 0, size: std::mem::size_of::<Block>() };

/// A block literal with one word of context, for an Apple call that answers through a completion block. Made on the
/// stack: the call copies it before returning (a plain bitwise copy, as there are no helpers), and the copy runs
/// `invoke(block, ...)` once, later, on any thread. `invoke` reads `ctx` back from the block it's handed.
#[repr(C)]
pub struct Block { isa: *const c_void, flags: i32, reserved: i32, invoke: *const c_void, desc: *const BlockDesc, pub ctx: *const c_void }

impl Block {
    /// `invoke` is an `unsafe extern "C" fn(*const Block, ...)` with the block's own arguments after the first.
    pub fn new(invoke: *const c_void, ctx: *const c_void) -> Block {
        Block { isa: unsafe { std::ptr::addr_of!(_NSConcreteStackBlock) as *const c_void }, flags: 0, reserved: 0, invoke, desc: &BLOCK_DESC, ctx }
    }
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
