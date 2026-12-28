const express = require('express');
const mongoose = require('mongoose');
const path = require('path');
const Snippet = require('./models/snippet');

const app = express();


app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use('/styles', express.static(path.join(__dirname, 'styles')));
app.use('/javascript', express.static(path.join(__dirname, 'javascript')));

app.get('/', (req, res) => {
    res.render('home');
});

app.get('/about', (req, res) => {
    res.render('about');
});

// Deal from the end so the browser can pop IDs without shifting the array.
function shuffle(ids, previousId) {
    for (let i = ids.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    if (ids.length > 1 && String(ids.at(-1)) === previousId) {
        const last = ids.length - 1;
        const j = Math.floor(Math.random() * last);
        [ids[last], ids[j]] = [ids[j], ids[last]];
    }
}

app.get('/api/snippet/:language/:difficulty', async (req, res) => {
    const { language, difficulty } = req.params;
    if (!Snippet.LANGUAGES.includes(language) || !Snippet.DIFFICULTIES.includes(difficulty)) {
        return res.status(400).json({ error: 'Unsupported language or difficulty' });
    }
    let { id } = req.query;
    if (id !== undefined && !mongoose.isObjectIdOrHexString(id)) {
        return res.status(400).json({ error: 'Invalid snippet ID' });
    }

    const category = { language, difficulty };
    try {
        // Load IDs only once per round. Subsequent draws are indexed lookups.
        let remainingIds;
        if (!id) {
            const ids = await Snippet.distinct('_id', category);
            shuffle(ids, req.query.previousId);
            id = ids.pop();
            if (req.query.deck === '1') remainingIds = ids;
        }
        const snippet = id && await Snippet.findOne({ _id: id, ...category }, 'code').lean();
        if (!snippet) {
            return res.status(404).json({ error: 'No snippets found' });
        }
        res.set('Cache-Control', 'no-store');
        res.json({ id: snippet._id, ...category, code: snippet.code, remainingIds });
    } catch (error) {
        console.error('Could not load snippets:', error.message);
        return res.status(503).json({ error: 'Snippets are temporarily unavailable.' });
    }
});

// Importing the app in tests shouldn't connect to the development database.
module.exports = app;

if (require.main === module) {
    require('dotenv').config();
    // Visitor analytics stay off unless an Umami website ID is set.
    app.locals.umamiId = process.env.UMAMI_WEBSITE_ID;
    mongoose.connect(process.env.MONGO_URI)
        .then(() => {
            // Hosts such as Render choose the port; 7070 is for local use.
            const port = process.env.PORT || 7070;
            app.listen(port, () => {
                console.log(`server running on port ${port}`);
            });
        })
        .catch(err => {
            console.error('Failed to connect to MongoDB', err);
            process.exitCode = 1;
        });
}