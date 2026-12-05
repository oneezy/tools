"""Run one explicitly approved publisher installer on Windows and save its outcome as JSON.

Never called by local inventory. The signer check and the elevation retry call Windows directly
(WinVerifyTrust, ShellExecuteExW with the runas verb), so no PowerShell is involved.
"""
from __future__ import annotations
import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import time

SUCCESS = (0, 3010)
RESTART = (3010, 1641)
USER_CANCELLED = 1602
RESTART_INITIATED = 1641
ELEVATION_REQUIRED = 740
ELEVATION_DECLINED = 1223


class Declined(Exception):
    pass


def command_line(installer, arguments):
    if Path(installer).suffix.lower() == ".msi":
        msiexec = os.environ.get("SystemRoot", r"C:\Windows") + r"\System32\msiexec.exe"
        return msiexec, '/i "' + installer + '" /norestart'
    # Catalog arguments are fixed trusted flags, never user or remote command text.
    return installer, " ".join(arguments)


def run(installer, expected_signer="", arguments=()):
    outcome = dict(exit_code=None, restart_required=False, cancelled=False, error=None)
    try:
        if expected_signer:
            subject = signer_subject(installer)
            if not subject or expected_signer.lower() not in subject.lower():
                raise ValueError("Installer signature does not match " + expected_signer + ".")
        code = start(*command_line(installer, arguments))
        outcome.update(exit_code=code, restart_required=code in RESTART, cancelled=code == USER_CANCELLED)
        if code not in SUCCESS:
            outcome["error"] = "Installer exited " + str(code) + "."
        if code == RESTART_INITIATED:
            outcome["error"] = "Installer reported a restart initiated despite the no-restart policy. Manual attention required."
    except Declined as error:
        outcome.update(error=str(error), cancelled=True)
    except Exception as error:
        outcome["error"] = str(error)
    return outcome


def signer_subject(path):
    """The leaf signer's subject when the embedded Authenticode signature is valid, else None."""
    import ctypes
    from ctypes import wintypes

    class GUID(ctypes.Structure):
        _fields_ = [("Data1", wintypes.DWORD), ("Data2", wintypes.WORD), ("Data3", wintypes.WORD),
                    ("Data4", ctypes.c_ubyte * 8)]

    class FileInfo(ctypes.Structure):
        _fields_ = [("cbStruct", wintypes.DWORD), ("pcwszFilePath", wintypes.LPCWSTR),
                    ("hFile", wintypes.HANDLE), ("pgKnownSubject", ctypes.POINTER(GUID))]

    class TrustData(ctypes.Structure):
        _fields_ = [("cbStruct", wintypes.DWORD), ("pPolicyCallbackData", ctypes.c_void_p),
                    ("pSIPClientData", ctypes.c_void_p), ("dwUIChoice", wintypes.DWORD),
                    ("fdwRevocationChecks", wintypes.DWORD), ("dwUnionChoice", wintypes.DWORD),
                    ("pFile", ctypes.POINTER(FileInfo)), ("dwStateAction", wintypes.DWORD),
                    ("hWVTStateData", wintypes.HANDLE), ("pwszURLReference", wintypes.LPCWSTR),
                    ("dwProvFlags", wintypes.DWORD), ("dwUIContext", wintypes.DWORD),
                    ("pSignatureSettings", ctypes.c_void_p)]

    class ProviderCert(ctypes.Structure):
        _fields_ = [("cbStruct", wintypes.DWORD), ("pCert", ctypes.c_void_p)]

    wintrust, crypt32 = ctypes.WinDLL("wintrust"), ctypes.WinDLL("crypt32")
    wintrust.WinVerifyTrust.argtypes = [wintypes.HWND, ctypes.POINTER(GUID), ctypes.c_void_p]
    wintrust.WinVerifyTrust.restype = ctypes.c_long
    wintrust.WTHelperProvDataFromStateData.argtypes = [wintypes.HANDLE]
    wintrust.WTHelperProvDataFromStateData.restype = ctypes.c_void_p
    wintrust.WTHelperGetProvSignerFromChain.argtypes = [ctypes.c_void_p, wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
    wintrust.WTHelperGetProvSignerFromChain.restype = ctypes.c_void_p
    wintrust.WTHelperGetProvCertFromChain.argtypes = [ctypes.c_void_p, wintypes.DWORD]
    wintrust.WTHelperGetProvCertFromChain.restype = ctypes.POINTER(ProviderCert)
    crypt32.CertGetNameStringW.argtypes = [ctypes.c_void_p, wintypes.DWORD, wintypes.DWORD, ctypes.c_void_p,
                                           wintypes.LPWSTR, wintypes.DWORD]
    crypt32.CertGetNameStringW.restype = wintypes.DWORD

    verify_v2 = GUID(0x00AAC56B, 0xCD44, 0x11D0, (ctypes.c_ubyte * 8)(0x8C, 0xC2, 0x00, 0xC0, 0x4F, 0xC2, 0x95, 0xEE))
    file_info = FileInfo(ctypes.sizeof(FileInfo), str(Path(path).resolve()), None, None)
    # No UI, whole file, no revocation lookup, keep state for the signer query: what Get-AuthenticodeSignature asks.
    data = TrustData(cbStruct=ctypes.sizeof(TrustData), dwUIChoice=2, fdwRevocationChecks=0, dwUnionChoice=1,
                     pFile=ctypes.pointer(file_info), dwStateAction=1, dwProvFlags=0x10)
    try:
        if wintrust.WinVerifyTrust(None, ctypes.byref(verify_v2), ctypes.byref(data)) != 0:
            return None
        provider = wintrust.WTHelperProvDataFromStateData(data.hWVTStateData)
        signer = provider and wintrust.WTHelperGetProvSignerFromChain(provider, 0, False, 0)
        cert = signer and wintrust.WTHelperGetProvCertFromChain(signer, 0)
        if not cert:
            return None
        # CERT_NAME_RDN_TYPE with CERT_X500_NAME_STR | CERT_NAME_STR_REVERSE_FLAG: the "CN=..., O=..." form .NET shows.
        kind = wintypes.DWORD(3 | 0x02000000)
        size = crypt32.CertGetNameStringW(cert.contents.pCert, 2, 0, ctypes.byref(kind), None, 0)
        name = ctypes.create_unicode_buffer(size)
        crypt32.CertGetNameStringW(cert.contents.pCert, 2, 0, ctypes.byref(kind), name, size)
        return name.value
    finally:
        data.dwStateAction = 2
        wintrust.WinVerifyTrust(None, ctypes.byref(verify_v2), ctypes.byref(data))


def start(program, parameters):
    """Start the installer, retry elevated on ERROR_ELEVATION_REQUIRED, and wait for it and its descendants."""
    try:
        process = subprocess.Popen(subprocess.list2cmdline([program]) + (" " + parameters if parameters else ""))
    except OSError as error:
        if getattr(error, "winerror", None) != ELEVATION_REQUIRED:
            raise
        return wait_tree(start_elevated(program, parameters), close=True)
    try:
        return wait_tree(int(process._handle))
    finally:
        process.wait()


def start_elevated(program, parameters):
    import ctypes
    from ctypes import wintypes

    class ExecuteInfo(ctypes.Structure):
        _fields_ = [("cbSize", wintypes.DWORD), ("fMask", ctypes.c_ulong), ("hwnd", wintypes.HWND),
                    ("lpVerb", wintypes.LPCWSTR), ("lpFile", wintypes.LPCWSTR), ("lpParameters", wintypes.LPCWSTR),
                    ("lpDirectory", wintypes.LPCWSTR), ("nShow", ctypes.c_int), ("hInstApp", wintypes.HINSTANCE),
                    ("lpIDList", ctypes.c_void_p), ("lpClass", wintypes.LPCWSTR), ("hkeyClass", wintypes.HKEY),
                    ("dwHotKey", wintypes.DWORD), ("hIconOrMonitor", wintypes.HANDLE), ("hProcess", wintypes.HANDLE)]

    shell32 = ctypes.WinDLL("shell32", use_last_error=True)
    # ShellExecuteEx can hand the launch to a shell extension, which needs COM on this thread.
    ctypes.WinDLL("ole32").CoInitializeEx(None, 0x2 | 0x4)
    shell32.ShellExecuteExW.argtypes = [ctypes.POINTER(ExecuteInfo)]
    shell32.ShellExecuteExW.restype = wintypes.BOOL
    # SEE_MASK_NOCLOSEPROCESS | SEE_MASK_NOASYNC | SEE_MASK_FLAG_NO_UI; SW_SHOWNORMAL.
    info = ExecuteInfo(cbSize=ctypes.sizeof(ExecuteInfo), fMask=0x40 | 0x100 | 0x400, lpVerb="runas",
                       lpFile=program, lpParameters=parameters or None, nShow=1)
    if not shell32.ShellExecuteExW(ctypes.byref(info)):
        code = ctypes.get_last_error()
        if code == ELEVATION_DECLINED:
            raise Declined("Elevation was declined; the installer did not start.")
        raise OSError(None, ctypes.FormatError(code), program, code)
    if not info.hProcess:
        raise OSError("The elevated installer started without a process handle to wait on.")
    return info.hProcess


def wait_tree(handle, close=False):
    """Like Start-Process -Wait: wait for the process, then for every process it started, when a job can hold them."""
    import ctypes
    from ctypes import wintypes

    class Accounting(ctypes.Structure):
        _fields_ = [("TotalUserTime", ctypes.c_int64), ("TotalKernelTime", ctypes.c_int64),
                    ("ThisPeriodTotalUserTime", ctypes.c_int64), ("ThisPeriodTotalKernelTime", ctypes.c_int64),
                    ("TotalPageFaultCount", wintypes.DWORD), ("TotalProcesses", wintypes.DWORD),
                    ("ActiveProcesses", wintypes.DWORD), ("TotalTerminatedProcesses", wintypes.DWORD)]

    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel32.CreateJobObjectW.argtypes = [ctypes.c_void_p, wintypes.LPCWSTR]
    kernel32.CreateJobObjectW.restype = wintypes.HANDLE
    kernel32.AssignProcessToJobObject.argtypes = [wintypes.HANDLE, wintypes.HANDLE]
    kernel32.QueryInformationJobObject.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p,
                                                   wintypes.DWORD, ctypes.c_void_p]
    kernel32.WaitForSingleObject.argtypes = [wintypes.HANDLE, wintypes.DWORD]
    kernel32.WaitForSingleObject.restype = wintypes.DWORD
    kernel32.GetExitCodeProcess.argtypes = [wintypes.HANDLE, ctypes.POINTER(wintypes.DWORD)]
    kernel32.CloseHandle.argtypes = [wintypes.HANDLE]

    job = kernel32.CreateJobObjectW(None, None)
    # An elevated process cannot join a job from this unelevated one; then only the process is awaited.
    held = bool(job) and bool(kernel32.AssignProcessToJobObject(job, handle))
    try:
        # Short waits keep Ctrl+C deliverable to Python.
        while (waited := kernel32.WaitForSingleObject(handle, 250)) == 0x102:
            pass
        if waited != 0:
            raise OSError("Could not wait for the installer.")
        if held:
            info = Accounting()
            while (kernel32.QueryInformationJobObject(job, 1, ctypes.byref(info), ctypes.sizeof(info), None)
                   and info.ActiveProcesses):
                time.sleep(0.25)
        code = wintypes.DWORD()
        if not kernel32.GetExitCodeProcess(handle, ctypes.byref(code)):
            raise OSError("Could not read the installer's exit code.")
        return code.value
    finally:
        if job:
            kernel32.CloseHandle(job)
        if close:
            kernel32.CloseHandle(handle)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--installer", required=True)
    parser.add_argument("--signer", default="")
    parser.add_argument("--result", required=True, type=Path)
    parser.add_argument("--arguments", default="[]", help="JSON list of the catalog's installer flags")
    args = parser.parse_args(argv)
    outcome = dict(exit_code=None, restart_required=False, cancelled=False, error=None)
    try:
        outcome = run(args.installer, args.signer, json.loads(args.arguments))
    except Exception as error:
        outcome["error"] = str(error)
    finally:
        args.result.write_text(json.dumps(outcome, indent=2) + "\n", encoding="utf-8")
    return 0 if outcome["exit_code"] in SUCCESS and not outcome["error"] else 1


if __name__ == "__main__":
    sys.exit(main())
