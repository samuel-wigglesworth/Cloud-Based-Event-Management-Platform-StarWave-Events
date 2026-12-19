const { query } = require('../config/database');

async function getEvents(req, res) {
  try {
    const { category, search, status } = req.query;
    let sql = 'SELECT * FROM events WHERE 1=1';
    const params = [];

    if (category && category !== 'All') {
      sql += ' AND category = ?';
      params.push(category);
    }
    if (status && status !== 'All') {
      sql += ' AND status = ?';
      params.push(status);
    }
    if (search) {
      sql += ' AND (title LIKE ? OR description LIKE ? OR venue LIKE ?)';
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    sql += ' ORDER BY start_date ASC';

    const events = await query(sql, params);
    res.json(events);
  } catch (err) {
    console.error('Failed to fetch events:', err);
    res.status(500).json({ error: err.message });
  }
}

async function getEventBySlug(req, res) {
  try {
    const { slug } = req.params;
    const events = await query('SELECT * FROM events WHERE slug = ? OR id = ?', [slug, slug]);
    if (!events || events.length === 0) {
      return res.status(404).json({ error: 'Event not found' });
    }

    const event = events[0];
    const schedules = await query(
      'SELECT * FROM schedules WHERE event_id = ? ORDER BY start_time ASC',
      [event.id]
    );
    const media = await query(
      'SELECT * FROM media_assets WHERE event_id = ? ORDER BY uploaded_at DESC',
      [event.id]
    );

    res.json({
      ...event,
      schedules: schedules || [],
      mediaAssets: media || []
    });
  } catch (err) {
    console.error('Failed to fetch event:', err);
    res.status(500).json({ error: err.message });
  }
}

async function createEvent(req, res) {
  try {
    const {
      title,
      tagline,
      description,
      category,
      venue,
      start_date,
      end_date,
      capacity,
      ticket_price,
      poster_url,
      video_url
    } = req.body;

    if (!title || !category || !venue || !start_date || !end_date) {
      return res.status(400).json({
        error: 'title, category, venue, start_date, and end_date are required'
      });
    }

    const slug =
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)+/g, '') +
      '-' +
      Math.floor(Math.random() * 1000);

    const result = await query(
      `INSERT INTO events (slug, title, tagline, description, category, venue, start_date, end_date, capacity, ticket_price, poster_url, video_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        slug,
        title,
        tagline || '',
        description || '',
        category,
        venue,
        start_date,
        end_date,
        parseInt(capacity, 10) || 500,
        parseFloat(ticket_price) || 0.0,
        poster_url || '',
        video_url || ''
      ]
    );

    res.status(201).json({ id: result.insertId, slug, title });
  } catch (err) {
    console.error('Failed to create event:', err);
    res.status(500).json({ error: err.message });
  }
}

async function deleteEvent(req, res) {
  try {
    const { id } = req.params;
    await query('DELETE FROM schedules WHERE event_id = ?', [id]);
    await query('DELETE FROM bookings WHERE event_id = ?', [id]);
    await query('DELETE FROM media_assets WHERE event_id = ?', [id]);
    await query('DELETE FROM events WHERE id = ?', [id]);

    res.json({ ok: true });
  } catch (err) {
    console.error('Failed to delete event:', err);
    res.status(500).json({ error: err.message });
  }
}

module.exports = {
  getEvents,
  getEventBySlug,
  createEvent,
  deleteEvent
};
