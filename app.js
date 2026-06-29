const CLAUSES = [
  {
    name: "Term",
    heading: /\b(term|agreement term|contract term)\b/i,
    fallback: /\b(initial term|renewal term|effective date|commence|expires?|expiration)\b/i,
  },
  {
    name: "Payment",
    heading: /\b(payment|fees?|invoic(?:e|ing)|compensation)\b/i,
    fallback: /\b(pay(?:ment)?|invoice|fee|due within|net \d+|late charge|taxes)\b/i,
  },
  {
    name: "Termination",
    heading: /\b(termination|terminate|termination for cause|termination for convenience)\b/i,
    fallback: /\b(terminate|termination|breach|notice of termination|cure period)\b/i,
  },
  {
    name: "Liability Cap",
    heading: /\b(limitation of liability|liability cap|cap on liability|maximum liability)\b/i,
    fallback: /\b(liability (?:shall|will) not exceed|aggregate liability|maximum liability|cap on liability)\b/i,
  },
  {
    name: "Indemnity",
    heading: /\b(indemnity|indemnification|indemnify)\b/i,
    fallback: /\b(indemnif(?:y|ies|ication)|hold harmless|defend .* harmless)\b/i,
  },
];

const SAMPLE_CONTRACT = `MASTER SERVICES AGREEMENT

1. Term. This Agreement begins on January 1, 2026 and continues for an initial term of twelve months. The Agreement renews for successive one-year periods unless either party gives notice at least thirty days before the end of the then-current term.

2. Payment. Customer will pay Provider the fees listed in each statement of work. Provider may invoice monthly, and all undisputed amounts are due within thirty days after Customer receives an invoice.

3. Termination. Either party may terminate this Agreement for material breach if the breach remains uncured thirty days after written notice. Customer may terminate any statement of work for convenience on sixty days' written notice.

4. Limitation of Liability. Except for excluded claims, each party's aggregate liability arising out of this Agreement will not exceed the fees paid or payable under the applicable statement of work during the twelve months before the claim.

5. Indemnification. Provider will defend, indemnify, and hold harmless Customer from third-party claims alleging that the services infringe intellectual property rights.`;

const textArea = document.querySelector("#contractText");
const fileInput = document.querySelector("#fileInput");
const fileName = document.querySelector("#fileName");
const statusEl = document.querySelector("#status");
const resultsBody = document.querySelector("#resultsBody");
const matchCount = document.querySelector("#matchCount");
const dropZone = document.querySelector("#dropZone");

document.querySelector("#extractButton").addEventListener("click", renderResults);
document.querySelector("#sampleButton").addEventListener("click", () => {
  textArea.value = SAMPLE_CONTRACT;
  setStatus("Sample loaded");
  renderResults();
});
document.querySelector("#clearButton").addEventListener("click", () => {
  textArea.value = "";
  fileInput.value = "";
  fileName.textContent = "or paste contract text below";
  setStatus("Ready");
  renderRows(emptyResults());
});

fileInput.addEventListener("change", async (event) => {
  const [file] = event.target.files;
  if (!file) return;
  await loadFile(file);
});

dropZone.addEventListener("dragover", (event) => {
  event.preventDefault();
  dropZone.classList.add("dragging");
});

dropZone.addEventListener("dragleave", () => {
  dropZone.classList.remove("dragging");
});

dropZone.addEventListener("drop", async (event) => {
  event.preventDefault();
  dropZone.classList.remove("dragging");
  const [file] = event.dataTransfer.files;
  if (file) await loadFile(file);
});

renderRows(emptyResults());

async function loadFile(file) {
  fileName.textContent = file.name;
  setStatus("Reading");

  try {
    const text = await extractFileText(file);
    textArea.value = text.trim();
    setStatus(text.trim() ? "Loaded" : "No text");
    renderResults();
  } catch (error) {
    console.error(error);
    setStatus("Upload issue");
    textArea.value = "";
    renderRows(emptyResults());
    alert(error.message || "Could not read this file.");
  }
}

async function extractFileText(file) {
  const name = file.name.toLowerCase();
  if (file.type.includes("text") || name.endsWith(".txt")) {
    return file.text();
  }

  const buffer = await file.arrayBuffer();
  if (name.endsWith(".docx") || file.type.includes("wordprocessingml")) {
    return extractDocxText(buffer);
  }

  if (name.endsWith(".pdf") || file.type.includes("pdf")) {
    return extractPdfText(buffer);
  }

  throw new Error("Please upload a TXT, DOCX, or PDF file.");
}

function renderResults() {
  const text = textArea.value.trim();
  if (!text) {
    setStatus("Ready");
    renderRows(emptyResults());
    return;
  }

  const results = extractClauses(text);
  renderRows(results);
  setStatus("Extracted");
}

function extractClauses(text) {
  const blocks = buildBlocks(text);

  return CLAUSES.map((clause) => {
    const headingMatch = blocks.find((block) => clause.heading.test(block.heading));
    const bodyMatch = blocks.find((block) => clause.heading.test(block.text));
    const fallbackMatch = blocks.find((block) => clause.fallback.test(block.text));
    const match = headingMatch || bodyMatch || fallbackMatch;

    return {
      clause: clause.name,
      text: match ? cleanResult(match.text) : "Not Found",
      found: Boolean(match),
    };
  });
}

function buildBlocks(text) {
  const normalized = text
    .replace(/\r/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const rawBlocks = normalized.split(/\n\s*\n|(?=\n?\s*(?:section\s+)?\d+(?:\.\d+)*[\).]\s+[A-Z])/i);
  return rawBlocks
    .map((block) => block.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .map((block) => {
      const heading = inferHeading(block);
      return { heading, text: block };
    });
}

function inferHeading(block) {
  const cleaned = block.replace(/^\s*(?:section\s+)?\d+(?:\.\d+)*[\).]?\s*/i, "");
  const headingMatch = cleaned.match(/^([A-Z][A-Za-z /-]{2,70}?)(?:\.|:|\s+-\s)/);
  return headingMatch ? headingMatch[1].trim() : cleaned.slice(0, 90);
}

function cleanResult(text) {
  return text.replace(/\s+/g, " ").trim();
}

function emptyResults() {
  return CLAUSES.map((clause) => ({
    clause: clause.name,
    text: "Not Found",
    found: false,
  }));
}

function renderRows(results) {
  resultsBody.innerHTML = "";
  const found = results.filter((result) => result.found).length;
  matchCount.textContent = `${found} found`;

  for (const result of results) {
    const row = document.createElement("tr");
    const clauseCell = document.createElement("td");
    const textCell = document.createElement("td");

    clauseCell.textContent = result.clause;
    textCell.textContent = result.text;
    textCell.className = result.found ? "found" : "missing";

    row.append(clauseCell, textCell);
    resultsBody.append(row);
  }
}

function setStatus(message) {
  statusEl.textContent = message;
}

async function extractDocxText(buffer) {
  const files = await unzip(buffer);
  const documentParts = [...files.keys()]
    .filter((name) => /^word\/(document|header\d+|footer\d+)\.xml$/.test(name))
    .sort();

  if (!documentParts.length) {
    throw new Error("This DOCX does not contain readable document text.");
  }

  const decoder = new TextDecoder();
  return documentParts
    .map((name) => xmlToText(decoder.decode(files.get(name))))
    .join("\n\n");
}

async function unzip(buffer) {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const end = findEndOfCentralDirectory(bytes);
  const fileCount = view.getUint16(end + 10, true);
  let offset = view.getUint32(end + 16, true);
  const entries = [];

  for (let index = 0; index < fileCount; index += 1) {
    if (view.getUint32(offset, true) !== 0x02014b50) break;
    const compression = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const fileNameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const nameBytes = bytes.slice(offset + 46, offset + 46 + fileNameLength);
    const name = new TextDecoder().decode(nameBytes);
    entries.push({ name, compression, compressedSize, localOffset });
    offset += 46 + fileNameLength + extraLength + commentLength;
  }

  const files = new Map();
  for (const entry of entries) {
    const localNameLength = view.getUint16(entry.localOffset + 26, true);
    const localExtraLength = view.getUint16(entry.localOffset + 28, true);
    const dataStart = entry.localOffset + 30 + localNameLength + localExtraLength;
    const compressed = bytes.slice(dataStart, dataStart + entry.compressedSize);
    const content = entry.compression === 8 ? await inflate(compressed, "deflate-raw") : compressed;
    files.set(entry.name, content);
  }

  return files;
}

function findEndOfCentralDirectory(bytes) {
  for (let offset = bytes.length - 22; offset >= Math.max(0, bytes.length - 66000); offset -= 1) {
    if (
      bytes[offset] === 0x50 &&
      bytes[offset + 1] === 0x4b &&
      bytes[offset + 2] === 0x05 &&
      bytes[offset + 3] === 0x06
    ) {
      return offset;
    }
  }
  throw new Error("Could not read this DOCX archive.");
}

async function inflate(bytes, format) {
  if (!("DecompressionStream" in window)) {
    throw new Error("This browser cannot decompress uploaded Office or PDF content.");
  }

  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function xmlToText(xml) {
  return xml
    .replace(/<w:tab\/>/g, "\t")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<\/w:tr>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/\n{3,}/g, "\n\n");
}

async function extractPdfText(buffer) {
  const raw = new TextDecoder("latin1").decode(buffer);
  const chunks = [];
  const streamRegex = /<<(?:.|\n|\r)*?>>\s*stream\r?\n?([\s\S]*?)\r?\n?endstream/g;
  let match;

  while ((match = streamRegex.exec(raw))) {
    const header = match[0].slice(0, Math.max(0, match[0].indexOf("stream")));
    const streamText = match[1];
    let readable = streamText;

    if (/\/FlateDecode\b/.test(header)) {
      try {
        const bytes = Uint8Array.from(streamText, (char) => char.charCodeAt(0) & 0xff);
        readable = new TextDecoder("latin1").decode(await inflate(bytes, "deflate"));
      } catch {
        readable = "";
      }
    }

    const text = extractPdfOperators(readable);
    if (text.trim()) chunks.push(text);
  }

  const directText = extractPdfOperators(raw);
  if (directText.trim()) chunks.push(directText);

  const output = chunks.join("\n").replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (!output) {
    throw new Error("No selectable text was found in this PDF.");
  }
  return output;
}

function extractPdfOperators(content) {
  const pieces = [];
  const stringPattern = /\((?:\\.|[^\\)])*\)\s*Tj|\[(?:[^\]])*]\s*TJ/g;
  const hexPattern = /<([0-9a-fA-F\s]+)>\s*Tj/g;
  let match;

  while ((match = stringPattern.exec(content))) {
    const token = match[0];
    if (token.endsWith("Tj")) {
      const literal = token.match(/\((?:\\.|[^\\)])*\)/);
      if (literal) pieces.push(decodePdfString(literal[0]));
    } else {
      const innerStrings = token.match(/\((?:\\.|[^\\)])*\)/g) || [];
      pieces.push(innerStrings.map(decodePdfString).join(""));
    }
  }

  while ((match = hexPattern.exec(content))) {
    pieces.push(decodeHexString(match[1]));
  }

  return pieces.join("\n");
}

function decodePdfString(value) {
  const inner = value.replace(/^\(/, "").replace(/\)$/, "");
  return inner
    .replace(/\\([nrtbf()\\])/g, (_, char) => {
      const escapes = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", "(": "(", ")": ")", "\\": "\\" };
      return escapes[char] || char;
    })
    .replace(/\\([0-7]{1,3})/g, (_, octal) => String.fromCharCode(parseInt(octal, 8)));
}

function decodeHexString(value) {
  const clean = value.replace(/\s+/g, "");
  let output = "";
  for (let index = 0; index < clean.length; index += 2) {
    output += String.fromCharCode(parseInt(clean.slice(index, index + 2).padEnd(2, "0"), 16));
  }
  return output;
}
