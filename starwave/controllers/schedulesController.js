const { query } = require('../config/database');

async function getSchedulesByEvent(req, res) {
  try {
    const { eventId } = req.params;
    const schedules = await query(
      'SELECT * FROM schedules WHERE event_id = ? ORDER BY start_time ASC',
      [eventId]
    );
    res.json(schedules);
  } catch (err) {
    console.error('Failed to fetch schedules:', err);
    res.status(500).json({ error: err.message });
  }
}

async function addSchedule(req, res) {
  try {
    const {
      event_id,
      track_name,
      session_title,
      speaker_name,
      speaker_role,
      start_time,
      end_time,
      location_room,
      description
    } = req.body;

    if (!event_id || !session_title || !start_time || !end_time) {
      return res.status(400).json({
        error: 'event_id, session_title, start_time, and end_time are required'
      });
    }

    const result = await query(
      `INSERT INTO schedules (event_id, track_name, session_title, speaker_name, speaker_role, start_time, end_time, location_room, description)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        event_id,
        track_name || 'General',
        session_title,
        speaker_name || '',
        speaker_role || '',
        start_time,
        end_time,
        location_room || 'Main Hall',
        description || ''
      ]
    );

    res.status(201).json({ id: result.insertId });
  } catch (err) {
    console.error('Failed to add schedule:', err);
    res.status(500).json({ error: err.message });
  }
}

async function deleteSchedule(req, res) {
  try {
    const { id } = req.params;
    await query('DELETE FROM schedules WHERE id = ?', [id]);
    res.json({ ok: true });
  } catch (err) {
    console.error('Failed to delete schedule:', err);
    res.status(500).json({ error: err.message });
  }
}

module.exports = {
  getSchedulesByEvent,
  addSchedule,
  deleteSchedule
};
