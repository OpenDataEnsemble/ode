//! Folder grants live outside the portable profile and its workspace.
use std::path::Path;

#[cfg(target_os = "macos")]
mod native {
    use std::ffi::{CString, c_char};
    use std::path::Path;
    use std::sync::OnceLock;

    unsafe extern "C" {
        fn ode_sandbox_mode() -> i32;
        fn ode_access_folder(directory: *const c_char, selected: bool) -> bool;
        fn ode_forget_folder(directory: *const c_char);
    }

    pub(super) fn mode() -> i32 {
        static MODE: OnceLock<i32> = OnceLock::new();
        // SAFETY: no arguments. A running binary's entitlements do not change.
        *MODE.get_or_init(|| unsafe { ode_sandbox_mode() })
    }

    pub(super) fn access(path: &Path, selected: bool) -> bool {
        let Ok(directory) = CString::new(path.as_os_str().as_encoded_bytes()) else {
            return false;
        };
        // SAFETY: Foundation copies the string before this call returns.
        unsafe { ode_access_folder(directory.as_ptr(), selected) }
    }

    pub(super) fn forget(path: &Path) {
        if let Ok(directory) = CString::new(path.as_os_str().as_encoded_bytes()) {
            // SAFETY: the pointer is valid for the duration of this call.
            unsafe { ode_forget_folder(directory.as_ptr()) }
        }
    }
}

#[cfg(not(target_os = "macos"))]
mod native {
    use std::path::Path;
    pub(super) fn mode() -> i32 {
        0
    }
    pub(super) fn access(_: &Path, _: bool) -> bool {
        false
    }
    pub(super) fn forget(_: &Path) {}
}

pub(super) fn enabled() -> bool {
    native::mode() != 0
}

pub(super) fn missing_entitlement() -> bool {
    native::mode() < 0
}

pub(super) fn access(path: &Path, data_dir: &Path, selected: bool) -> bool {
    !enabled() || path.starts_with(data_dir) || native::access(path, selected)
}

pub(super) fn forget(path: &Path, data_dir: &Path) {
    if enabled() && !path.starts_with(data_dir) {
        native::forget(path);
    }
}
