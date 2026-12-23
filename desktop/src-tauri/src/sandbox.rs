//! The Mac sandbox must restore a grant before any migrations, mkdirs or SQLite opens.
use super::{
    AppConfigFile, AppCtxHandle, CustodianError, ServerProfile, active_profile_ref,
    default_app_config, ensure_workspace_layout, init_db, initialize_desktop,
    sqlite_path_for_workspace, workspace_access,
};
use rusqlite::{Connection, OpenFlags};
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Startup {
    sandboxed: bool,
    reconnect_path: Option<String>,
}

// Only a missing file means first launch. A broken file must never be
// replaced with an empty profile, even if a previous launch was interrupted.
fn saved_config(path: &Path) -> Result<Option<AppConfigFile>, String> {
    let raw = match fs::read(path) {
        Ok(raw) => raw,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(format!("Cannot read {}: {e}", path.display())),
    };
    let config: AppConfigFile = serde_json::from_slice(&raw)
        .map_err(|e| format!("Cannot read profiles in {}: {e}", path.display()))?;
    if config.schema_version != super::schema_version_default() {
        return Err(
            "Unsupported profile format. Open it with a compatible version of ODE Desktop.".into(),
        );
    }
    active_profile_ref(&config)?;
    Ok(Some(config))
}

fn folder(profile: &ServerProfile) -> Result<&Path, String> {
    let path = Path::new(profile.workspace_path.as_deref().unwrap_or_default());
    if !path.is_absolute() || Path::new(&profile.database_path) != sqlite_path_for_workspace(path) {
        return Err("The saved profile and workspace paths disagree. Check the profile backup before continuing.".into());
    }
    Ok(path)
}

fn verify_database(path: &Path) -> Result<(), String> {
    let database = sqlite_path_for_workspace(path);
    let conn =
        Connection::open_with_flags(&database, OpenFlags::SQLITE_OPEN_READ_WRITE).map_err(|e| {
            format!(
                "Cannot open the existing database at {}: {e}",
                database.display()
            )
        })?;
    conn.prepare("SELECT id, payload, dirty FROM observations LIMIT 0")
        .map_err(|e| {
            format!(
                "Cannot read the saved observations at {}: {e}",
                database.display()
            )
        })?;
    Ok(())
}

// Re-authorizing an existing profile is never a request to move or initialize it.
fn reconnect(
    path: &Path,
    selected: &Path,
    authorize: impl FnOnce(&Path) -> bool,
) -> Result<(), String> {
    if selected != path {
        return Err(format!("Choose the original folder at {}.", path.display()));
    }
    verify_database(path)?;
    if !authorize(path) {
        return Err(
            "macOS could not save permission for this workspace. Select the folder again.".into(),
        );
    }
    Ok(())
}

fn restore(path: &Path, data_dir: &Path, app: &AppHandle, prompt: bool) -> Result<bool, String> {
    if workspace_access::access(path, data_dir, false) && verify_database(path).is_ok() {
        return Ok(true);
    }
    if !prompt {
        return Ok(false);
    }
    let Some(selected) = app
        .dialog()
        .file()
        .set_title(format!(
            "Reconnect the original workspace at {}",
            path.display()
        ))
        .blocking_pick_folder()
    else {
        return Ok(false);
    };
    let selected = selected.into_path().map_err(|e| e.to_string())?;
    reconnect(path, &selected, |p| {
        workspace_access::access(p, data_dir, true)
    })?;
    Ok(true)
}

// Invoked only for brand-new profiles or an explicit change in Profiles.
// An existing workspace must already have a valid database. Refuse to
// initialize an old layout, a partial backup or an unrelated nonempty folder.
pub(super) fn provision(path: &Path, data_dir: &Path) -> Result<(), String> {
    if !path.is_absolute() {
        return Err("Choose an absolute workspace path using Browse.".into());
    }
    if sqlite_path_for_workspace(path)
        .try_exists()
        .map_err(|e| e.to_string())?
    {
        verify_database(path)?;
        return remember(path, data_dir);
    }
    if path.try_exists().map_err(|e| e.to_string())? {
        for entry in fs::read_dir(path).map_err(|e| e.to_string())? {
            if entry.map_err(|e| e.to_string())?.file_name() != ".DS_Store" {
                return Err(
                    "Select an empty folder or an existing ODE workspace with its database.".into(),
                );
            }
        }
    }
    remember(path, data_dir)?;
    ensure_workspace_layout(path)?;
    let db = Connection::open(sqlite_path_for_workspace(path)).map_err(|e| e.to_string())?;
    init_db(&db)?;
    Ok(())
}

fn remember(path: &Path, data_dir: &Path) -> Result<(), String> {
    if !workspace_access::access(path, data_dir, true) {
        return Err("Choose the workspace using Browse to grant macOS folder access.".into());
    }
    Ok(())
}

// Restoring a profile must never open a picker or grant access from a path string.
fn restrict_local_tools(profile: &mut ServerProfile) {
    profile.local_tools_enabled = false;
    if profile.custom_app_developer_mode {
        profile.custom_app_developer_mode = profile
            .custom_app_local_folder
            .as_deref()
            .is_some_and(|folder| workspace_access::preview(Path::new(folder), false));
    }
}

#[tauri::command]
pub(super) async fn choose_preview_folder(app: AppHandle) -> Result<Option<String>, String> {
    if !workspace_access::enabled() {
        return Err("Preview bookmarks require a sandboxed Mac.".into());
    }
    let Some(selected) = app
        .dialog()
        .file()
        .set_title("Select the local app folder containing index.html")
        .blocking_pick_folder()
    else {
        return Ok(None);
    };
    let path = selected.into_path().map_err(|e| e.to_string())?;
    super::validate_custom_app_dev_source_folder(&path)?;
    if !workspace_access::preview(&path, true) {
        return Err(
            "macOS could not save permission for this app folder. Choose Browse again.".into(),
        );
    }
    Ok(Some(path.to_string_lossy().into_owned()))
}

pub(super) fn prepare_profile(
    ctx: &AppCtxHandle,
    profile: &mut ServerProfile,
    path: &Path,
) -> Result<(), String> {
    let unchanged = {
        let cfg = ctx.config.lock().map_err(|_| "failed to lock config")?;
        cfg.profiles
            .iter()
            .any(|p| p.id == profile.id && p.workspace_path == profile.workspace_path)
    };
    if unchanged {
        verify_database(path)?;
    } else {
        provision(path, &ctx.data_dir)?;
    }
    profile.database_path = sqlite_path_for_workspace(path)
        .to_string_lossy()
        .into_owned();
    profile.attachments_path = None;
    restrict_local_tools(profile);
    Ok(())
}

pub(super) fn check_switch(ctx: &AppCtxHandle, id: &str, app: &AppHandle) -> Result<(), String> {
    if workspace_access::enabled() {
        let path = {
            let cfg = ctx.config.lock().map_err(|_| "failed to lock config")?;
            let profile = cfg
                .profiles
                .iter()
                .find(|p| p.id == id)
                .ok_or("profile not found")?;
            folder(profile)?.to_path_buf()
        };
        if !restore(&path, &ctx.data_dir, app, true)? {
            return Err(
                "Workspace access was cancelled. Your active profile has not changed.".into(),
            );
        }
    }
    Ok(())
}

pub(super) fn open_database(path: &Path) -> Result<Connection, CustodianError> {
    if workspace_access::enabled() {
        return Ok(Connection::open_with_flags(
            path,
            OpenFlags::SQLITE_OPEN_READ_WRITE,
        )?);
    }
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    Ok(Connection::open(path)?)
}

pub(super) fn save_config(
    path: &Path,
    cfg: &AppConfigFile,
    previous: &AppConfigFile,
    data_dir: &Path,
) -> Result<(), CustodianError> {
    let bytes = serde_json::to_vec_pretty(cfg)?;
    if !workspace_access::enabled() {
        fs::write(path, bytes)?;
        return Ok(());
    }
    let tmp = path.with_extension("json.new");
    fs::write(&tmp, bytes)?;
    fs::rename(tmp, path)?;
    for profile in &previous.profiles {
        if let Some(source) = profile.custom_app_local_folder.as_deref()
            && !cfg
                .profiles
                .iter()
                .any(|p| p.custom_app_local_folder.as_deref() == Some(source))
        {
            workspace_access::forget_preview(Path::new(source));
        }
        if let Some(ws) = profile.workspace_path.as_deref()
            && !cfg
                .profiles
                .iter()
                .any(|p| p.workspace_path.as_deref() == Some(ws))
        {
            workspace_access::forget(Path::new(ws), data_dir);
        }
    }
    Ok(())
}

// Delay publishing AppCtx until recovery succeeds. No other command can
// accidentally open a new database from a disconnected profile meanwhile.
#[tauri::command]
pub(super) async fn prepare_desktop(app: AppHandle, reconnect: bool) -> Result<Startup, String> {
    static STARTUP: Mutex<()> = Mutex::new(());
    let _guard = STARTUP.lock().map_err(|_| "failed to lock startup")?;
    if workspace_access::missing_entitlement() {
        return Err(
            "The Mac app is missing its sandbox entitlement. Reinstall a correctly signed build."
                .into(),
        );
    }
    let sandboxed = workspace_access::enabled();
    let ready = Startup {
        sandboxed,
        reconnect_path: None,
    };
    if app.try_state::<AppCtxHandle>().is_some() {
        return Ok(ready);
    }
    if !sandboxed {
        return Err("Desktop initialization did not complete.".into());
    }
    let data_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let config_path: PathBuf = app
        .path()
        .app_config_dir()
        .map_err(|e| e.to_string())?
        .join("config.json");
    let mut cfg = if let Some(cfg) = saved_config(&config_path)? {
        let path = folder(active_profile_ref(&cfg)?)?;
        if !restore(path, &data_dir, &app, reconnect)? {
            return Ok(Startup {
                sandboxed,
                reconnect_path: Some(path.display().to_string()),
            });
        }
        cfg
    } else {
        let cfg = default_app_config(&data_dir);
        provision(folder(active_profile_ref(&cfg)?)?, &data_dir)?;
        cfg
    };
    for profile in &mut cfg.profiles {
        restrict_local_tools(profile);
    }
    initialize_desktop(&app, config_path, data_dir, cfg)?;
    Ok(ready)
}

#[cfg(test)]
mod tests {
    use super::super::DefaultAppMode;
    use super::*;

    #[test]
    fn workbench_preference_survives_sandbox_restrictions() {
        let mut cfg = default_app_config(Path::new("/tmp/ode-workbench"));
        let profile = &mut cfg.profiles[0];
        profile.default_app_mode = DefaultAppMode::Workbench;
        profile.custom_app_developer_mode = true;
        profile.local_tools_enabled = true;
        restrict_local_tools(profile);
        assert_eq!(profile.default_app_mode, DefaultAppMode::Workbench);
        assert!(!profile.custom_app_developer_mode);
        assert!(!profile.local_tools_enabled);
    }

    #[test]
    fn preview_source_must_not_overlap_or_redirect_the_mirror() {
        let dir = Fixture::new();
        let ws = dir.0.join("workspace");
        let local = dir.0.join("local-app");
        let mirror = ws.join("bundles/dev-local/app");
        fs::create_dir_all(&mirror).unwrap();
        fs::create_dir_all(&local).unwrap();
        assert!(super::super::validate_preview_tree(&ws, &local).is_ok());
        assert!(super::super::validate_preview_tree(&ws, &dir.0).is_err());
        assert!(super::super::validate_preview_tree(&ws, &mirror).is_err());
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(&ws, local.join("outside")).unwrap();
            assert!(super::super::validate_preview_tree(&ws, &local).is_err());
        }
    }

    struct Fixture(PathBuf);

    impl Fixture {
        fn new() -> Self {
            let root = std::env::temp_dir().join(format!("ode-sandbox-{}", uuid::Uuid::new_v4()));
            fs::create_dir(&root).unwrap();
            Self(root)
        }
    }

    impl Drop for Fixture {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn backup_preserves_pending_data_and_cannot_overwrite_the_source_or_an_earlier_copy() {
        let dir = Fixture::new();
        let path = dir.0.join("workspace");
        provision(&path, &dir.0).unwrap();
        let archive = dir.0.join("backup.zip");
        let pending = "attachments/pending/note.txt";
        fs::write(path.join(pending), "unsent").unwrap();
        assert!(crate::write_workspace_backup(&path, &path.join("backup.zip")).is_err());
        crate::write_workspace_backup(&path, &archive).unwrap();
        assert!(crate::write_workspace_backup(&path, &archive).is_err());
        let mut zip = zip::ZipArchive::new(fs::File::open(&archive).unwrap()).unwrap();
        assert!(zip.by_name("sqlite/custodian.sqlite3").unwrap().size() > 0);
        assert_eq!(
            std::io::read_to_string(zip.by_name(pending).unwrap()).unwrap(),
            "unsent"
        );
        fs::remove_file(sqlite_path_for_workspace(&path)).unwrap();
        let partial = dir.0.join("partial.zip");
        assert!(crate::write_workspace_backup(&path, &partial).is_err());
        assert!(!partial.exists());
    }

    #[test]
    fn only_a_missing_config_is_a_first_launch() {
        let dir = Fixture::new();
        let file = dir.0.join("config.json");
        assert!(saved_config(&file).unwrap().is_none());
        assert!(saved_config(&dir.0).is_err());
        for raw in ["", "{", r#"{"profiles":[],"activeProfileId":"missing"}"#] {
            fs::write(&file, raw).unwrap();
            assert!(saved_config(&file).is_err());
            assert_eq!(fs::read_to_string(&file).unwrap(), raw);
        }
        let mut config = default_app_config(&dir.0);
        config.schema_version += 1;
        fs::write(&file, serde_json::to_vec(&config).unwrap()).unwrap();
        assert!(saved_config(&file).is_err());
    }

    #[test]
    fn reconnect_never_creates_a_missing_database_or_adopts_a_partial_backup() {
        let dir = Fixture::new();
        let ws = dir.0.join("external");
        assert!(reconnect(&ws, &ws, |_| true).is_err());
        assert!(!ws.exists());
        fs::create_dir_all(ws.join("attachments/pending")).unwrap();
        assert!(provision(&ws, &dir.0).is_err());
        assert!(!sqlite_path_for_workspace(&ws).exists());
        fs::create_dir_all(ws.join("sqlite")).unwrap();
        fs::write(sqlite_path_for_workspace(&ws), b"unreadable").unwrap();
        assert!(reconnect(&ws, &ws, |_| true).is_err());
        assert_eq!(
            fs::read(sqlite_path_for_workspace(&ws)).unwrap(),
            b"unreadable"
        );
    }

    #[test]
    fn denied_then_restored_access_keeps_the_profile_offline_edit_and_pending_attachment() {
        let dir = Fixture::new();
        let config = default_app_config(&dir.0);
        let file = dir.0.join("config.json");
        let bytes = serde_json::to_vec(&config).unwrap();
        fs::write(&file, &bytes).unwrap();
        let saved = saved_config(&file).unwrap().unwrap();
        let profile = active_profile_ref(&saved).unwrap();
        let path = folder(profile).unwrap();
        provision(path, &dir.0).unwrap();
        let db = sqlite_path_for_workspace(path);
        let attachment = path.join("attachments/pending/photo.jpg");
        fs::write(&attachment, b"pending").unwrap();
        Connection::open(&db).unwrap().execute(
            "INSERT INTO observations (id, payload, dirty, last_saved_at) VALUES ('offline', ?1, 1, '2026-01-01')",
            [r#"{"answer":42}"#],
        ).unwrap();

        assert!(reconnect(path, &dir.0, |_| panic!("wrong folder was authorized")).is_err());
        assert!(reconnect(path, path, |_| false).is_err());
        assert_eq!(fs::read(&file).unwrap(), bytes);
        reconnect(path, path, |p| p == path).unwrap();
        assert_eq!(saved.active_profile_id, config.active_profile_id);
        let answer: String = Connection::open(&db)
            .unwrap()
            .query_row(
                "SELECT payload FROM observations WHERE id='offline' AND dirty=1",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(answer, r#"{"answer":42}"#);
        assert_eq!(fs::read(attachment).unwrap(), b"pending");
    }
}
