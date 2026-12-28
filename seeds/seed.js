const path = require('node:path');
const mongoose = require('mongoose');
const { readLibrary, importSnippets } = require('./library');

async function seed() {
    const args = process.argv.slice(2);
    const folders = args.filter(arg => arg !== '--dry-run');
    if (folders.length > 1 || folders[0]?.startsWith('-')) {
        throw new Error('Usage: node seeds/seed.js [--dry-run] [folder]');
    }

    const { docs, duplicates } = await readLibrary(folders[0]);
    const counts = {};
    for (const { language, difficulty } of docs) {
        const group = `${language}/${difficulty}`;
        counts[group] = (counts[group] ?? 0) + 1;
    }
    console.table(counts);
    console.log(`${docs.length} unique snippets in files; ${duplicates} duplicates skipped.`);
    if (args.includes('--dry-run')) return;

    require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
    if (!process.env.MONGO_URI) throw new Error('Set MONGO_URI before importing snippets.');
    try {
        await mongoose.connect(process.env.MONGO_URI);
        const inserted = await importSnippets(docs);
        console.log(`Inserted ${inserted}; ${docs.length - inserted} already in ${mongoose.connection.name}.`);
    } finally {
        await mongoose.disconnect();
    }
}

seed().catch(err => {
    console.error(err.message);
    process.exitCode = 1;
});