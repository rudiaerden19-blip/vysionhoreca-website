# Retail: één korte ESC p (pin 2) via RAW — geen GDI-pagina, geen 4x kick, geen strook.
param(
  [Parameter(Mandatory = $true)][string]$PrinterName,
  [string]$PrinterProfile = 'epson'
)

$ErrorActionPreference = 'Stop'
if ($PrinterProfile -eq 'td80') {
  $kick = [byte[]](
    0x10, 0x14, 0x01, 0x00, 0x01,
    0x10, 0x14, 0x01, 0x01, 0x01,
    0x1B, 0x70, 0x00, 0x19, 0xFA
  )
} else {
  $kick = [byte[]](0x1B, 0x70, 0x00, 0x19, 0xFA)
}

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public class RetailDrawerRaw {
  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
  public class DOCINFOW {
    [MarshalAs(UnmanagedType.LPWStr)] public string pDocName;
    [MarshalAs(UnmanagedType.LPWStr)] public string pOutputFile;
    [MarshalAs(UnmanagedType.LPWStr)] public string pDataType;
  }
  [DllImport("winspool.drv", EntryPoint="OpenPrinterW", SetLastError=true, CharSet=CharSet.Unicode)]
  static extern bool OpenPrinter(string pPrinterName, out IntPtr phPrinter, IntPtr pDefault);
  [DllImport("winspool.drv", EntryPoint="ClosePrinter", SetLastError=true)]
  static extern bool ClosePrinter(IntPtr hPrinter);
  [DllImport("winspool.drv", EntryPoint="StartDocPrinterW", SetLastError=true, CharSet=CharSet.Unicode)]
  static extern bool StartDocPrinter(IntPtr hPrinter, int Level, [In] DOCINFOW pDocInfo);
  [DllImport("winspool.drv", EntryPoint="EndDocPrinter", SetLastError=true)]
  static extern bool EndDocPrinter(IntPtr hPrinter);
  [DllImport("winspool.drv", EntryPoint="StartPagePrinter", SetLastError=true)]
  static extern bool StartPagePrinter(IntPtr hPrinter);
  [DllImport("winspool.drv", EntryPoint="EndPagePrinter", SetLastError=true)]
  static extern bool EndPagePrinter(IntPtr hPrinter);
  [DllImport("winspool.drv", EntryPoint="WritePrinter", SetLastError=true)]
  static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, int dwCount, out int dwWritten);
  public static bool Send(string printerName, byte[] bytes) {
    IntPtr h = IntPtr.Zero;
    if (!OpenPrinter(printerName, out h, IntPtr.Zero)) return false;
    try {
      DOCINFOW di = new DOCINFOW();
      di.pDocName = "Vysion Retail Drawer";
      di.pDataType = "RAW";
      if (!StartDocPrinter(h, 1, di)) return false;
      try {
        if (!StartPagePrinter(h)) return false;
        IntPtr p = Marshal.AllocCoTaskMem(bytes.Length);
        try {
          Marshal.Copy(bytes, 0, p, bytes.Length);
          int written;
          bool ok = WritePrinter(h, p, bytes.Length, out written);
          EndPagePrinter(h);
          return ok && written == bytes.Length;
        } finally { Marshal.FreeCoTaskMem(p); }
      } finally { EndDocPrinter(h); }
    } finally { ClosePrinter(h); }
  }
}
'@

try {
  if ([RetailDrawerRaw]::Send($PrinterName, $kick)) {
    Write-Output 'OK retail-drawer-raw'
    exit 0
  }
} catch { }

Write-Error "Retail RAW drawer mislukt voor: $PrinterName"
exit 1