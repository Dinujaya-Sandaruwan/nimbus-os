import { motion } from 'framer-motion';
import { useState } from 'react';

import { useEscape } from '@/hooks/useEscape';
import type { CalendarEvent, Frequency } from '@/lib/ics';

import styles from './Calendar.module.css';
import type { CalendarFile } from './data';
import { addDays, DAY, fromInputs, toDateInput, toTimeInput } from './dates';

export interface EditorState {
  event: CalendarEvent;
  calendarPath: string;
  isNew: boolean;
}

interface EventEditorProps {
  state: EditorState;
  calendars: CalendarFile[];
  onSave: (event: CalendarEvent, calendarPath: string) => void;
  onDelete: () => void;
  onClose: () => void;
}

type Repeat = 'none' | Frequency;

export function EventEditor({ state, calendars, onSave, onDelete, onClose }: EventEditorProps) {
  const { event } = state;
  const lastDay = event.allDay ? addDays(event.end, -1) : event.end;
  const [title, setTitle] = useState(event.title);
  const [allDay, setAllDay] = useState(event.allDay);
  const [startDate, setStartDate] = useState(toDateInput(event.start));
  const [startTime, setStartTime] = useState(toTimeInput(event.start));
  const [endDate, setEndDate] = useState(toDateInput(lastDay));
  const [endTime, setEndTime] = useState(toTimeInput(event.end));
  const [repeat, setRepeat] = useState<Repeat>(event.repeat?.frequency ?? 'none');
  const [calendarPath, setCalendarPath] = useState(state.calendarPath);
  const [location, setLocation] = useState(event.location);
  const [notes, setNotes] = useState(event.notes);
  const [error, setError] = useState<string | null>(null);
  useEscape(onClose);

  const submit = (form: React.SyntheticEvent<HTMLFormElement>) => {
    form.preventDefault();
    const start = fromInputs(startDate, allDay ? '00:00' : startTime);
    let end = fromInputs(endDate, allDay ? '00:00' : endTime);
    if (!start || !end) {
      setError('Enter a valid date and time.');
      return;
    }
    // All-day events end at midnight after their last day.
    if (allDay) end = new Date(end.getTime() + DAY);
    if (end <= start) {
      setError('The event must end after it starts.');
      return;
    }
    onSave(
      {
        ...event,
        title: title.trim() || 'New Event',
        allDay,
        start,
        end,
        location: location.trim(),
        notes: notes.trim(),
        repeat:
          repeat === 'none'
            ? null
            : {
                ...(event.repeat?.frequency === repeat ? event.repeat : {}),
                frequency: repeat,
                interval: event.repeat?.frequency === repeat ? event.repeat.interval : 1,
              },
      },
      calendarPath,
    );
  };

  return (
    <motion.div
      className={styles.editorBackdrop}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.form
        className={styles.editor}
        role="dialog"
        aria-label={state.isNew ? 'New event' : 'Edit event'}
        initial={{ scale: 0.96, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.97, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
      >
        <input
          className={styles.titleField}
          aria-label="Title"
          placeholder="New Event"
          value={title}
          autoFocus
          onChange={(e) => setTitle(e.target.value)}
        />
        <label className={styles.field}>
          <span>All-day</span>
          <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />
        </label>
        <div className={styles.field}>
          <span>Starts</span>
          <input
            type="date"
            aria-label="Start date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
          {!allDay && (
            <input
              type="time"
              aria-label="Start time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
            />
          )}
        </div>
        <div className={styles.field}>
          <span>Ends</span>
          <input
            type="date"
            aria-label="End date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
          {!allDay && (
            <input
              type="time"
              aria-label="End time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
            />
          )}
        </div>
        <label className={styles.field}>
          <span>Repeat</span>
          <select value={repeat} onChange={(e) => setRepeat(e.target.value as Repeat)}>
            <option value="none">Never</option>
            <option value="DAILY">Every Day</option>
            <option value="WEEKLY">Every Week</option>
            <option value="MONTHLY">Every Month</option>
            <option value="YEARLY">Every Year</option>
          </select>
        </label>
        <label className={styles.field}>
          <span>Calendar</span>
          <select value={calendarPath} onChange={(e) => setCalendarPath(e.target.value)}>
            {calendars.map((calendar) => (
              <option key={calendar.path} value={calendar.path}>
                {calendar.name}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          <span>Location</span>
          <input
            value={location}
            placeholder="Add location"
            onChange={(e) => setLocation(e.target.value)}
          />
        </label>
        <textarea
          className={styles.notesField}
          aria-label="Notes"
          placeholder="Add notes"
          value={notes}
          rows={3}
          onChange={(e) => setNotes(e.target.value)}
        />
        {event.repeat && !state.isNew && (
          <p className={styles.hint}>Changes apply to every repeat of this event.</p>
        )}
        {error && (
          <p className={styles.formError} role="alert">
            {error}
          </p>
        )}
        <div className={styles.editorButtons}>
          {!state.isNew && (
            <button type="button" className={styles.deleteButton} onClick={onDelete}>
              Delete
            </button>
          )}
          <span />
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" data-primary>
            {state.isNew ? 'Add' : 'Save'}
          </button>
        </div>
      </motion.form>
    </motion.div>
  );
}
