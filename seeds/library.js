const fs = require('node:fs');
const path = require('node:path');
const Snippet = require('../models/snippet');

// Keep the original python/beginner.txt format and allow additional packs
// such as python/beginner/loops.txt or python/beginner/greeting.py.
const extensions = { python: '.py', java: '.java', cpp: '.cpp' };

function entries(folder) {
    return fs.readdirSync(folder, { withFileTypes: true })
        .filter(entry => !entry.name.startsWith('.'));
}

function* libraryFiles(root) {
    for (const folder of entries(root)) {
        const language = folder.name;
        if (!folder.isDirectory() || !Snippet.LANGUAGES.includes(language)) {
            throw new Error(`Expected a language folder, found ${language}`);
        }
        const languageDir = path.join(root, language);

        for (const item of entries(languageDir)) {
            const difficulty = item.isDirectory() ? item.name : path.basename(item.name, '.txt');
            const itemPath = path.join(languageDir, item.name);
            if (!Snippet.DIFFICULTIES.includes(difficulty)) {
                throw new Error(`Unknown difficulty: ${itemPath}`);
            }
            const files = item.isDirectory() ? entries(itemPath) : [item];
            for (const file of files) {
                const source = path.join(item.isDirectory() ? itemPath : languageDir, file.name);
                const ext = path.extname(file.name);
                if (!file.isFile() || !['.txt', extensions[language]].includes(ext)) {
                    throw new Error(`Unsupported snippet file: ${source}`);
                }
                yield { language, difficulty, source, ext };
            }
        }
    }
}

async function readLibrary(root = path.join(__dirname, 'data')) {
    const { cleanCode } = await import('../javascript/cleanCode.js');
    const docs = [];
    const seen = new Set();
    let duplicates = 0;

    for (const { language, difficulty, source, ext } of libraryFiles(root)) {
        const content = fs.readFileSync(source, 'utf8').replace(/\r\n?/g, '\n');
        const snippets = ext === '.txt' ? content.split(/^===$/m) : [content];
        // Legacy packs may end with a separator after the final example.
        if (snippets.length > 1 && !snippets.at(-1).trim()) snippets.pop();
        for (const [index, raw] of snippets.entries()) {
            const location = `${source} (snippet ${index + 1})`;
            if (raw.trim().length > 5000) throw new Error(`Snippet too long: ${location}`);
            const code = cleanCode(raw);
            if (!code) throw new Error(`Empty snippet: ${location}`);
            if (code.length > 5000 || /[^\x20-\x7e\n]/.test(code)) {
                throw new Error(`Expected up to 5000 printable ASCII characters or newlines: ${location}`);
            }
            const key = `${language}:${difficulty}:${code}`;
            if (seen.has(key)) {
                duplicates++;
                continue;
            }
            seen.add(key);
            docs.push({ language, difficulty, code });
        }
    }
    if (!docs.length) throw new Error(`No snippets found in ${root}`);
    return { docs, duplicates };
}

async function importSnippets(docs) {
    // Matches legacy documents too. Never drop the collection or change existing IDs.
    await Snippet.collection.createIndex({ language: 1, difficulty: 1, code: 1 }, { unique: true });
    let inserted = 0;
    const batchSize = 500;
    for (let i = 0; i < docs.length; i += batchSize) {
        const operations = docs.slice(i, i + batchSize).map(doc => ({
            updateOne: {
                filter: doc,
                update: { $setOnInsert: doc },
                upsert: true
            }
        }));
        const result = await Snippet.bulkWrite(operations);
        inserted += result.upsertedCount;
    }
    return inserted;
}

module.exports = { readLibrary, importSnippets };
