fn main() {
    // Re-embed Windows icon when `icons/icon.ico` changes (incremental builds may skip otherwise).
    println!("cargo:rerun-if-changed=icons/icon.ico");
    println!("cargo:rerun-if-changed=tauri.conf.json");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        println!("cargo:rerun-if-changed=src/workspace_access.m");
        cc::Build::new()
            .file("src/workspace_access.m")
            .flag("-fobjc-arc")
            .compile("workspace_access");
        println!("cargo:rustc-link-lib=framework=Foundation");
        println!("cargo:rustc-link-lib=framework=Security");
    }
    tauri_build::build()
}
