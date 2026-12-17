/**
 * The uploaded file cannot be processed as a whole (not an XLSX workbook,
 * too large, wrong headers…). Its message is safe to show to the user: it
 * never carries parser internals or the content of the file.
 */
export class WorkbookFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = WorkbookFormatError.name;
  }
}
