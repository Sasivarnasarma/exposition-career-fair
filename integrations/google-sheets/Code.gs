/* Paste this file into the sheet owner's Apps Script project. Never add secrets here. */
var SYNC_HEADERS = [
  "Registration ID",
  "Reference",
  "Event",
  "Registered at",
  "Full name",
  "Email",
  "Telephone",
  "District",
  "LinkedIn",
  "Portfolio",
  "Institution",
  "Faculty",
  "Degree",
  "Specialization",
  "Academic status",
  "Graduation year",
  "GPA",
  "Career positions",
  "Other career position",
  "First preference",
  "Opportunities",
  "Referral source",
  "Other referral",
  "Accuracy confirmed",
  "Event updates",
  "Privacy agreement",
  "Privacy version",
  "Consent recorded at",
  "Email verified at",
  "Last synced at",
];

function jsonReply(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(
    ContentService.MimeType.JSON,
  );
}

function constantEqual(left, right) {
  var mismatch = left.length ^ right.length;
  for (var i = 0; i < left.length; i++)
    mismatch |= left.charCodeAt(i) ^ (right.charCodeAt(i) || 0);
  return mismatch === 0;
}

function validMessage(envelope, secret) {
  if (
    !envelope ||
    Object.keys(envelope).sort().join(",") !== "payload,signature,timestamp" ||
    !Number.isSafeInteger(envelope.timestamp) ||
    Math.abs(Date.now() - envelope.timestamp) > 300000 ||
    typeof envelope.payload !== "string" ||
    envelope.payload.length > 65536 ||
    typeof envelope.signature !== "string" ||
    !/^[a-f0-9]{64}$/.test(envelope.signature)
  )
    throw new Error("INVALID_REQUEST");
  var bytes = Utilities.computeHmacSha256Signature(
    String(envelope.timestamp) + "." + envelope.payload,
    secret,
    Utilities.Charset.UTF_8,
  );
  var expected = bytes
    .map(function (b) {
      return ("0" + ((b + 256) % 256).toString(16)).slice(-2);
    })
    .join("");
  if (!constantEqual(expected, envelope.signature))
    throw new Error("NOT_AUTHORISED");
  var message = JSON.parse(envelope.payload);
  if (
    !message ||
    Object.keys(message).sort().join(",") !==
      "cells,id,operation,revision,schema" ||
    message.schema !== 1 ||
    typeof message.id !== "string" ||
    !/^[a-f0-9-]{36}$/i.test(message.id) ||
    !Number.isSafeInteger(message.revision) ||
    message.revision < 1 ||
    message.revision > 2147483647 ||
    ["delete", "upsert"].indexOf(message.operation) === -1 ||
    !Array.isArray(message.cells) ||
    message.cells.length !==
      (message.operation === "delete" ? 0 : SYNC_HEADERS.length) ||
    message.cells.some(function (cell) {
      return typeof cell !== "string" || cell.length > 8192;
    }) ||
    (message.operation === "upsert" && message.cells[0] !== message.id)
  )
    throw new Error("INVALID_PAYLOAD");
  return message;
}

function safeCell(value) {
  // Text formatting plus an escape protects formulas, phone prefixes and leading whitespace.
  return /^[\s\uFEFF\u200B-\u200F]*[=+\-@]/.test(value) ? "'" + value : value;
}

function matchingRows(sheet, id) {
  if (sheet.getLastRow() < 2) return [];
  return sheet
    .getRange(2, 1, sheet.getLastRow() - 1, 1)
    .createTextFinder(id)
    .matchEntireCell(true)
    .useRegularExpression(false)
    .findAll()
    .map(function (cell) {
      return cell.getRow();
    });
}

function ensureRow(sheet, row) {
  if (sheet.getMaxRows() < row)
    sheet.insertRowsAfter(sheet.getMaxRows(), row - sheet.getMaxRows());
}

function syncSheets(book, name) {
  if (name === "_SyncState") throw new Error("INVALID_CONFIGURATION");
  var data = book.getSheetByName(name) || book.insertSheet(name);
  if (data.getMaxColumns() < SYNC_HEADERS.length)
    data.insertColumnsAfter(
      data.getMaxColumns(),
      SYNC_HEADERS.length - data.getMaxColumns(),
    );
  if (data.getLastRow() === 0) {
    data
      .getRange(1, 1, 1, SYNC_HEADERS.length)
      .setValues([SYNC_HEADERS])
      .setFontWeight("bold");
    data.setFrozenRows(1);
  } else {
    var headers = data.getRange(1, 1, 1, SYNC_HEADERS.length).getValues()[0];
    if (JSON.stringify(headers) !== JSON.stringify(SYNC_HEADERS))
      throw new Error("HEADER_MISMATCH");
  }
  var state =
    book.getSheetByName("_SyncState") || book.insertSheet("_SyncState");
  if (state.getLastRow() === 0)
    state
      .getRange(1, 1, 1, 3)
      .setValues([["Registration ID", "Revision", "Applied"]]);
  state.hideSheet();
  return { data: data, state: state };
}

function doPost(e) {
  var lock;
  try {
    var properties = PropertiesService.getScriptProperties();
    var secret = properties.getProperty("SYNC_SECRET");
    var spreadsheetId = properties.getProperty("SPREADSHEET_ID");
    if (!secret || secret.length < 32 || secret.length > 256 || !spreadsheetId)
      throw new Error("NOT_CONFIGURED");
    if (
      !e ||
      !e.postData ||
      typeof e.postData.contents !== "string" ||
      e.postData.contents.length > 100000
    )
      throw new Error("INVALID_REQUEST");
    var message = validMessage(JSON.parse(e.postData.contents), secret);
    lock = LockService.getScriptLock();
    if (!lock.tryLock(5000)) throw new Error("BUSY");
    var sheets = syncSheets(
      SpreadsheetApp.openById(spreadsheetId),
      properties.getProperty("SHEET_NAME") || "Registrations",
    );
    var stateRows = matchingRows(sheets.state, message.id);
    if (stateRows.length > 1) throw new Error("DUPLICATE_STATE");
    var stateRow = stateRows[0] || sheets.state.getLastRow() + 1;
    var previous = stateRows.length
      ? Number(sheets.state.getRange(stateRow, 2).getValue())
      : 0;
    if (!Number.isSafeInteger(previous) || previous < 0)
      throw new Error("INVALID_STATE");
    var applied =
      stateRows.length &&
      sheets.state.getRange(stateRow, 3).getValue() === true;
    if (
      message.revision > previous ||
      (message.revision === previous && !applied)
    ) {
      // Reserve the revision before changing candidate rows. A partial failure must
      // not allow an older request to overwrite newer work. Equal revisions retry
      // until the write is marked applied; no candidate payload is kept in state.
      ensureRow(sheets.state, stateRow);
      sheets.state
        .getRange(stateRow, 1, 1, 3)
        .setValues([[message.id, message.revision, false]]);
      SpreadsheetApp.flush();
      var rows = matchingRows(sheets.data, message.id);
      if (message.operation === "delete") {
        rows
          .sort(function (a, b) {
            return b - a;
          })
          .forEach(function (row) {
            sheets.data.deleteRow(row);
          });
      } else {
        if (rows.length > 1) throw new Error("DUPLICATE_ROW");
        var row = rows[0] || sheets.data.getLastRow() + 1;
        ensureRow(sheets.data, row);
        sheets.data
          .getRange(row, 1, 1, SYNC_HEADERS.length)
          .setNumberFormat("@")
          .setValues([message.cells.map(safeCell)]);
      }
      // Only acknowledge after both the data and completion marker are flushed.
      SpreadsheetApp.flush();
      sheets.state
        .getRange(stateRow, 1, 1, 3)
        .setValues([[message.id, message.revision, true]]);
      SpreadsheetApp.flush();
    }
    return jsonReply({ ok: true, id: message.id, revision: message.revision });
  } catch (_) {
    // Do not return request bodies, candidate information, credentials or Google exceptions.
    return jsonReply({ ok: false, code: "SYNC_REJECTED" });
  } finally {
    if (lock && lock.hasLock()) lock.releaseLock();
  }
}

function doGet() {
  return jsonReply({ ok: false, code: "POST_REQUIRED" });
}
