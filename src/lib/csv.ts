export type ParsedCsv = {
  headers: string[];
  rows: string[][];
};

export function parseCsvText(text: string): ParsedCsv {
  const source = text.replace(/^\uFEFF/, "");
  if (!source.trim()) return { headers: [], rows: [] };
  const delimiter = detectDelimiter(source.split(/\r\n|\n|\r/, 1)[0] ?? "");
  const records = parseCsvRecords(source, delimiter).filter((record) => record.some((value) => value.trim()));
  if (records.length === 0) return { headers: [], rows: [] };
  return {
    headers: records[0].map((header) => header.toLowerCase()),
    rows: records.slice(1),
  };
}

function detectDelimiter(headerLine: string): string {
  return countUnquotedDelimiter(headerLine, ";") > countUnquotedDelimiter(headerLine, ",") ? ";" : ",";
}

function countUnquotedDelimiter(line: string, delimiter: string): number {
  let count = 0;
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const character = line[i];
    if (character === '"' && inQuotes && line[i + 1] === '"') {
      i++;
    } else if (character === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes && character === delimiter) {
      count++;
    }
  }

  return count;
}

function parseCsvRecords(source: string, delimiter: string): string[][] {
  const records: string[][] = [];
  const values: string[] = [];
  let value = "";
  let inQuotes = false;

  const finishField = () => {
    values.push(value.trim());
    value = "";
  };
  const finishRecord = () => {
    finishField();
    records.push([...values]);
    values.length = 0;
  };

  for (let i = 0; i < source.length; i++) {
    const character = source[i];
    if (inQuotes) {
      if (character === '"' && source[i + 1] === '"') {
        value += '"';
        i++;
      } else if (character === '"') {
        inQuotes = false;
      } else {
        value += character;
      }
    } else if (character === delimiter) {
      finishField();
    } else if (character === "\n" || character === "\r") {
      finishRecord();
      if (character === "\r" && source[i + 1] === "\n") i++;
    } else if (character === '"') {
      inQuotes = true;
    } else {
      value += character;
    }
  }
  if (value.length || values.length) finishRecord();
  return records;
}
