// macOS owns these grants. Never export bookmark data in profiles or workspace backups.
#import <Foundation/Foundation.h>
#import <Security/SecTask.h>
#include <stdbool.h>
#include <stdlib.h>

// A damaged preview or Store signature must never cause a fallback to the direct app.
int ode_sandbox_mode(void) {
    bool requiresSandbox = [NSBundle.mainBundle.bundleIdentifier isEqualToString:@"org.opendataensemble.custodian.sandbox"] ||
                           [[NSBundle.mainBundle objectForInfoDictionaryKey:@"ODEStoreBuild"] boolValue];
    SecTaskRef task = SecTaskCreateFromSelf(NULL);
    if (!task) return requiresSandbox ? -1 : 0;
    CFTypeRef value = SecTaskCopyValueForEntitlement(task, CFSTR("com.apple.security.app-sandbox"), NULL);
    bool enabled = value && CFEqual(value, kCFBooleanTrue);
    if (value) CFRelease(value);
    CFRelease(task);
    return enabled ? 1 : (requiresSandbox ? -1 : 0);
}

// Several background tasks can use a workspace at once. Hold one scope for
// each open directory until the last profile drops it or the process exits.
static NSMutableDictionary<NSString *, NSURL *> *scopes;

static void closeScopes(void) {
    @autoreleasepool {
        @synchronized ([NSUserDefaults class]) {
            for (NSURL *url in scopes.allValues) [url stopAccessingSecurityScopedResource];
            [scopes removeAllObjects];
        }
    }
}

static NSString *grantKey(NSString *path, bool preview) {
    return [(preview ? @"ode.preview." : @"ode.workspace.") stringByAppendingString:path];
}

static NSData *bookmarkFor(NSURL *url, bool preview) {
    NSURLBookmarkCreationOptions options = NSURLBookmarkCreationWithSecurityScope;
    if (preview) options |= NSURLBookmarkCreationSecurityScopeAllowOnlyReadAccess;
    return [url bookmarkDataWithOptions:options
         includingResourceValuesForKeys:nil relativeToURL:nil error:nil];
}

bool ode_access_folder(const char *directory, bool selected, bool preview) {
    @autoreleasepool {
        NSString *path = [NSString stringWithUTF8String:directory];
        if (!path.isAbsolutePath) return false;
        NSString *key = grantKey(path, preview);
        NSUserDefaults *defaults = NSUserDefaults.standardUserDefaults;
        @synchronized ([NSUserDefaults class]) {
            if (!scopes) {
                scopes = [NSMutableDictionary dictionary];
                atexit(closeScopes);
            }
            if (scopes[key] && !selected) return true;

            NSData *data = selected ? bookmarkFor([NSURL fileURLWithPath:path isDirectory:YES], preview)
                                    : [defaults dataForKey:key];
            if (!data) return false;
            BOOL stale = NO;
            NSURL *url = [NSURL URLByResolvingBookmarkData:data
                           options:NSURLBookmarkResolutionWithSecurityScope |
                                   NSURLBookmarkResolutionWithoutUI |
                                   NSURLBookmarkResolutionWithoutMounting
                           relativeToURL:nil bookmarkDataIsStale:&stale error:nil];
            // A renamed volume or moved directory needs explicit recovery.
            // Never silently redirect SQLite into a new directory.
            if (!url || ![url.path isEqualToString:path] ||
                ![url startAccessingSecurityScopedResource]) return false;
            if (stale) {
                data = bookmarkFor(url, preview);
                if (!data) {
                    [url stopAccessingSecurityScopedResource];
                    return false;
                }
            }
            if (stale || selected) [defaults setObject:data forKey:key];
            [scopes[key] stopAccessingSecurityScopedResource];
            scopes[key] = url;
            return true;
        }
    }
}

void ode_forget_folder(const char *directory, bool preview) {
    @autoreleasepool {
        NSString *path = [NSString stringWithUTF8String:directory];
        NSString *key = grantKey(path, preview);
        @synchronized ([NSUserDefaults class]) {
            [scopes[key] stopAccessingSecurityScopedResource];
            [scopes removeObjectForKey:key];
            [NSUserDefaults.standardUserDefaults removeObjectForKey:key];
        }
    }
}
