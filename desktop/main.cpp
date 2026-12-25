#include <windows.h>
#include <shlobj.h>
#include <string>
#include <WebView2.h>

static HWND window;
static ICoreWebView2Controller* controller;
static std::wstring assets;

static HRESULT failed(HRESULT hr) {
    wchar_t msg[256];
    swprintf(msg,256,L"无法启动编辑器 (0x%08lX)。请检查 WebView2 运行时和 www 目录。",hr);
    MessageBoxW(window,msg,L"PDF 编辑器",MB_ICONERROR);
    PostQuitMessage(1);
    return hr;
}

static void resize() {
    RECT rect{};
    if(controller && GetClientRect(window,&rect)) controller->put_Bounds(rect);
}

// Both callbacks have static storage and live until the message loop exits.
template<class Handler, class Result>
struct Callback final : Handler {
    IID iid{};
    HRESULT (*run)(Result*);
    Callback(const wchar_t* id, HRESULT (*fn)(Result*)) : run(fn) {
        IIDFromString(id,&iid);
    }
    ULONG STDMETHODCALLTYPE AddRef() override {return 2;}
    ULONG STDMETHODCALLTYPE Release() override {return 1;}
    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID id,void** out) override {
        if(!out) return E_POINTER;
        *out=nullptr;
        if(id!=IID_IUnknown && id!=iid) return E_NOINTERFACE;
        *out=static_cast<Handler*>(this);
        AddRef();
        return S_OK;
    }
    HRESULT STDMETHODCALLTYPE Invoke(HRESULT hr,Result* result) override {
        if(SUCCEEDED(hr)) hr=result?run(result):E_FAIL;
        return FAILED(hr)?failed(hr):S_OK;
    }
};

static HRESULT ready(ICoreWebView2Controller* c) {
    controller=c;
    c->AddRef();
    resize();
    ICoreWebView2* view=nullptr;
    HRESULT hr=c->get_CoreWebView2(&view);
    if(FAILED(hr)) return hr;
    IID iid{};
    IIDFromString(L"{A0D6DF20-3B92-416D-AA0C-437A9C727857}",&iid);
    ICoreWebView2_3* v3=nullptr;
    hr=view->QueryInterface(iid,(void**)&v3);
    if(SUCCEEDED(hr)) {
        hr=v3->SetVirtualHostNameToFolderMapping(L"editor.invalid",assets.c_str(),
            COREWEBVIEW2_HOST_RESOURCE_ACCESS_KIND_DENY);
        v3->Release();
    }
    if(SUCCEEDED(hr)) hr=view->Navigate(L"https://editor.invalid/index.html");
    view->Release();
    return hr;
}

static HRESULT createView(ICoreWebView2Environment* env) {
    static Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler,
        ICoreWebView2Controller> callback(L"{6c4819f3-c9b7-4260-8127-c9f5bde7f68c}",ready);
    return env->CreateCoreWebView2Controller(window,&callback);
}

static LRESULT CALLBACK events(HWND hwnd,UINT msg,WPARAM w,LPARAM l) {
    switch(msg) {
    case WM_SIZE: resize(); return 0;
    case WM_CLOSE:
        if(MessageBoxW(hwnd,L"关闭编辑器？未保存的修改将丢失。",L"PDF 编辑器",
            MB_OKCANCEL|MB_DEFBUTTON2)!=IDOK) return 0;
        break;
    case WM_DESTROY: PostQuitMessage(0); return 0;
    }
    return DefWindowProcW(hwnd,msg,w,l);
}

int WINAPI wWinMain(HINSTANCE instance,HINSTANCE,PWSTR,int show) {
    SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    if(FAILED(CoInitializeEx(nullptr,COINIT_APARTMENTTHREADED))) return 1;
    wchar_t path[32768]{};
    GetModuleFileNameW(nullptr,path,32768);
    std::wstring base(path);
    base.resize(base.find_last_of(L'\\')+1);
    assets=base+L"dist\\PDFEditor\\www";
    if(GetFileAttributesW((assets+L"\\index.html").c_str())==INVALID_FILE_ATTRIBUTES)
        return failed(HRESULT_FROM_WIN32(ERROR_FILE_NOT_FOUND));
    PWSTR local=nullptr;
    if(FAILED(SHGetKnownFolderPath(FOLDERID_LocalAppData,0,nullptr,&local))) return failed(E_FAIL);
    std::wstring profile=std::wstring(local)+L"\\ZhijianPDF\\WebView2";
    CoTaskMemFree(local);
    WNDCLASSW wc{};
    wc.hInstance=instance;
    wc.lpfnWndProc=events;
    wc.lpszClassName=L"ZhijianPDF";
    wc.hCursor=LoadCursor(nullptr,IDC_ARROW);
    RegisterClassW(&wc);
    window=CreateWindowW(wc.lpszClassName,L"PDF 编辑器",WS_OVERLAPPEDWINDOW,
        CW_USEDEFAULT,CW_USEDEFAULT,1280,850,nullptr,nullptr,instance,nullptr);
    if(!window) return 1;
    ShowWindow(window,show);
    static Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler,
        ICoreWebView2Environment> callback(L"{4e8a3389-c9d8-4bd2-b6b5-124fee6cc14d}",createView);
    HRESULT hr=CreateCoreWebView2EnvironmentWithOptions(nullptr,profile.c_str(),nullptr,&callback);
    if(FAILED(hr)) return failed(hr);
    MSG msg{};
    while(GetMessageW(&msg,nullptr,0,0)>0) {
        TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }
    if(controller){controller->Close();controller->Release();}
    CoUninitialize();
    return int(msg.wParam);
}
