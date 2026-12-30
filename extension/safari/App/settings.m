// Opens Safari's extension settings from the packaged app. A Node addon, not a helper program: Safari
// answers only the app that carries the extension, and only from its main executable. See docs/extension.md.
#import <Foundation/Foundation.h>
#import <SafariServices/SafariServices.h>

// Node-API's ABI is stable, so the few calls used are declared here rather than fetching Node's headers.
typedef struct napi_env__ *napi_env;
typedef struct napi_value__ *napi_value;
typedef struct napi_callback_info__ *napi_callback_info;
typedef struct napi_deferred__ *napi_deferred;
typedef struct napi_threadsafe_function__ *napi_threadsafe_function;
typedef int napi_status;
typedef napi_value (*napi_callback)(napi_env, napi_callback_info);
typedef void (*napi_finalize)(napi_env, void *, void *);
typedef void (*napi_threadsafe_function_call_js)(napi_env, napi_value, void *, void *);

extern napi_status napi_get_cb_info(napi_env, napi_callback_info, size_t *, napi_value *, napi_value *, void **);
extern napi_status napi_get_value_string_utf8(napi_env, napi_value, char *, size_t, size_t *);
extern napi_status napi_create_string_utf8(napi_env, const char *, size_t, napi_value *);
extern napi_status napi_create_error(napi_env, napi_value, napi_value, napi_value *);
extern napi_status napi_get_undefined(napi_env, napi_value *);
extern napi_status napi_create_promise(napi_env, napi_deferred *, napi_value *);
extern napi_status napi_resolve_deferred(napi_env, napi_deferred, napi_value);
extern napi_status napi_reject_deferred(napi_env, napi_deferred, napi_value);
extern napi_status napi_create_function(napi_env, const char *, size_t, napi_callback, void *, napi_value *);
extern napi_status napi_set_named_property(napi_env, napi_value, const char *, napi_value);
extern napi_status napi_throw_error(napi_env, const char *, const char *);
extern napi_status napi_create_threadsafe_function(napi_env, napi_value, napi_value, napi_value, size_t, size_t,
                                                   void *, napi_finalize, void *, napi_threadsafe_function_call_js,
                                                   napi_threadsafe_function *);
extern napi_status napi_call_threadsafe_function(napi_threadsafe_function, void *, int);
extern napi_status napi_release_threadsafe_function(napi_threadsafe_function, int);

/// Back on Node's thread: settles the promise. `data` is the error's text, or NULL.
static void settle(napi_env env, napi_value callback, void *context, void *data) {
    NSString *message = data ? CFBridgingRelease(data) : nil;
    if (!env) return; // Node is shutting down
    napi_deferred deferred = context;
    napi_value value;
    if (!message) {
        napi_get_undefined(env, &value);
        napi_resolve_deferred(env, deferred, value);
        return;
    }
    napi_create_string_utf8(env, message.UTF8String, SIZE_MAX, &value);
    napi_create_error(env, NULL, value, &value);
    napi_reject_deferred(env, deferred, value);
}

/// openSettings(extensionId: string): Promise<void>
static napi_value openSettings(napi_env env, napi_callback_info info) {
    size_t argc = 1;
    napi_value arg = NULL;
    char identifier[256];
    if (napi_get_cb_info(env, info, &argc, &arg, NULL, NULL) != 0 || argc < 1 ||
        napi_get_value_string_utf8(env, arg, identifier, sizeof identifier, NULL) != 0) {
        napi_throw_error(env, NULL, "openSettings takes the extension's id");
        return NULL;
    }
    napi_deferred deferred;
    napi_value promise, name;
    napi_threadsafe_function done;
    napi_create_string_utf8(env, "openSafariSettings", SIZE_MAX, &name);
    if (napi_create_promise(env, &deferred, &promise) != 0 ||
        napi_create_threadsafe_function(env, NULL, NULL, name, 0, 1, NULL, NULL, deferred, settle, &done) != 0) {
        napi_throw_error(env, NULL, "openSettings could not start");
        return NULL;
    }
    // Safari answers on a queue of its own
    [SFSafariApplication
        showPreferencesForExtensionWithIdentifier:@(identifier)
                                completionHandler:^(NSError *error) {
                                    NSString *text = error.description;
                                    void *data = text ? (void *)CFBridgingRetain(text) : NULL;
                                    napi_call_threadsafe_function(done, data, 0);
                                    napi_release_threadsafe_function(done, 0);
                                }];
    return promise;
}

__attribute__((visibility("default"))) napi_value napi_register_module_v1(napi_env env, napi_value exports) {
    napi_value function;
    napi_create_function(env, "openSettings", SIZE_MAX, openSettings, NULL, &function);
    napi_set_named_property(env, exports, "openSettings", function);
    return exports;
}
