const express = require('express');
const router = express.Router();
const { getEvents, getEventBySlug, createEvent, deleteEvent } = require('../controllers/eventsController');
const { getSchedulesByEvent, addSchedule, deleteSchedule } = require('../controllers/schedulesController');
const { createBooking, getBookings, getBookingByRef, cancelBooking } = require('../controllers/bookingsController');
const { upload, uploadMedia, getMediaAssets, getS3Stats } = require('../controllers/mediaController');

router.get('/events', getEvents);
router.get('/events/:slug', getEventBySlug);
router.post('/events', createEvent);
router.delete('/events/:id', deleteEvent);

router.get('/events/:eventId/schedules', getSchedulesByEvent);
router.post('/schedules', addSchedule);
router.delete('/schedules/:id', deleteSchedule);

router.get('/bookings', getBookings);
router.get('/bookings/:ref', getBookingByRef);
router.post('/bookings', createBooking);
router.patch('/bookings/:id/cancel', cancelBooking);

router.get('/media', getMediaAssets);
router.post('/media/upload', upload.single('mediaFile'), uploadMedia);
router.get('/media/s3-stats', getS3Stats);

module.exports = router;
