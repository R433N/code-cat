const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { readLibrary, importSnippets } = require('../seeds/library');
const Snippet = require('../models/snippet');

function fixture(t, files) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'codecat-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    for (const [name, content] of Object.entries(files)) {
        const file = path.join(root, name);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, content);
    }
    return root;
}

test('the bundled library has at least 20 distinct exercises in every category', async () => {
    const { docs, duplicates } = await readLibrary();
    assert.equal(duplicates, 0);
    for (const language of Snippet.LANGUAGES) {
        for (const difficulty of Snippet.DIFFICULTIES) {
            const items = docs.filter(doc => doc.language === language && doc.difficulty === difficulty);
            assert.ok(items.length >= 20, `${language}/${difficulty}`);
        }
    }
});

test('reads existing lists, new text packs and single files, skipping normalized duplicates', async t => {
    const root = fixture(t, {
        'python/beginner.txt': 'print(1)\r\n===\r\nprint(2)\r\n===\r\n',
        'python/beginner/extra.txt': '    print(2)  \n===\nprint(3)',
        'python/beginner/example.py': 'print(4)',
        'python/advanced/demo.py': 'print(1)'
    });
    const { docs, duplicates } = await readLibrary(root);
    assert.equal(duplicates, 1);
    assert.equal(docs.length, 5);
    assert.ok(docs.every(doc => doc.language === 'python'));
    assert.deepEqual(docs.filter(doc => doc.difficulty === 'beginner').map(doc => doc.code).sort(),
        ['print(1)', 'print(2)', 'print(3)', 'print(4)']);
});

test('rejects invalid imports and identifies the offending file or snippet', async t => {
    for (const [name, code, error] of [
        ['ruby/beginner.txt', 'foo', /ruby/],
        ['java/expert.txt', 'foo', /expert/],
        ['cpp/beginner/example.py', 'foo', /example\.py/],
        ['python/beginner.txt', 'ok\n===\n\t\n===\nok', /Empty snippet.*snippet 2/],
        ['python/beginner.txt', 'ok\n===\n\u0000', /ASCII.*snippet 2/],
        ['java/beginner.txt', 'a'.repeat(5001), /too long/]
    ]) {
        await assert.rejects(readLibrary(fixture(t, { [name]: code })), error);
    }
});

test('imports in batches, leaves existing records untouched and supports reruns', async t => {
    const docs = Array.from({ length: 501 }, (_, i) => ({
        language: 'python', difficulty: 'beginner', code: `print(${i})`
    }));
    const existing = new Set([docs[0].code, 'custom']);
    t.mock.method(Snippet.collection, 'createIndex', async () => {});
    const write = t.mock.method(Snippet, 'bulkWrite', async operations => {
        const before = existing.size;
        for (const { updateOne } of operations) {
            assert.equal(updateOne.upsert, true);
            assert.deepEqual(updateOne.update, { $setOnInsert: updateOne.filter });
            existing.add(updateOne.filter.code);
        }
        return { upsertedCount: existing.size - before };
    });
    assert.equal(await importSnippets(docs), 500);
    assert.equal(write.mock.callCount(), 2);
    assert.equal(await importSnippets(docs), 0);
    assert.ok(existing.has('custom'));
});
