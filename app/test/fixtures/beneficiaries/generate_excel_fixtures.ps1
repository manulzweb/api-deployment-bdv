param([string]$OutDir)
# Builds synthetic beneficiary workbooks with Microsoft Excel itself (COM).
# No real person is described: names, documents and emails are invented.
$ErrorActionPreference = 'Stop'
$headers = @('fullName','documentNumber','email','phone','sex','originSchool','iesId','programId','currentSemester','admissionDate','cohortYear')
$rows = @(
  @("Ñandú Pérez-O'Connor & Cía", '0012345678', 'excel-one@example.com', '3000000001', 'FEMALE', 'Colegio "Árbol" <Norte>', 'ies-a', 'program-a', 2, (Get-Date '2026-08-01'), 2026),
  $null,
  @('José Müller Ünal', '0000000042', 'excel-two@example.com', '0300000002', 'NOT_REPORTED', 'Institución Educativa Señor de los Milagros', 'ies-a', 'program-a', 1, (Get-Date '2026-02-15'), 2026)
)

function New-Workbook([string]$path, [bool]$date1904) {
  $excel = New-Object -ComObject Excel.Application
  $excel.Visible = $false
  $excel.DisplayAlerts = $false
  try {
    $book = $excel.Workbooks.Add()
    $book.Date1904 = $date1904
    $sheet = $book.Worksheets.Item(1)
    # Text columns as text, so leading zeros survive like a careful operator would set them.
    foreach ($col in 1..8) { $sheet.Columns.Item($col).NumberFormat = '@' }
    $sheet.Columns.Item(10).NumberFormat = 'yyyy-mm-dd'
    for ($c = 0; $c -lt $headers.Count; $c++) { $sheet.Cells.Item(1, $c + 1).Value2 = $headers[$c] }
    $r = 2
    foreach ($row in $rows) {
      if ($null -ne $row) {
        for ($c = 0; $c -lt $row.Count; $c++) {
          $value = $row[$c]
          if ($value -is [datetime]) { $sheet.Cells.Item($r, $c + 1).Value = $value }
          elseif ($value -is [int]) { $sheet.Cells.Item($r, $c + 1).Value2 = [double]$value } else { $sheet.Cells.Item($r, $c + 1).Value2 = [string]$value }
        }
      }
      $r++
    }
    $book.SaveAs($path, 51)  # xlOpenXMLWorkbook
    $book.Close($false)
  } finally {
    $excel.Quit()
    [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($excel)
  }
}

New-Workbook (Join-Path $OutDir 'valid-excel-1900.xlsx') $false
New-Workbook (Join-Path $OutDir 'valid-excel-1904.xlsx') $true
"done"
