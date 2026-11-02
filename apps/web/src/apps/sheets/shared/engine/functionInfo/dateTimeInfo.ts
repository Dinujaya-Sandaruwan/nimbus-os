import type { InfoTable } from './infoTypes';

const SERIAL = 'is a number in the date-time code used by Sheets.';
const HOLIDAYS =
  'is an optional set of one or more serial date numbers to exclude from the working calendar, such as state and federal holidays and floating holidays.';
const WEEKEND =
  'is a number or string specifying when weekends occur, 1 (Saturday and Sunday) if omitted.';

/** Date & Time functions: building, splitting and counting dates and times. */
export const DATE_TIME_INFO: InfoTable = {
  DATE: [
    'year, month, day',
    'Returns the number that represents the date in Sheets date-time code.',
    "is a number from 1900 or 1904 (depending on the workbook's date system) to 9999.",
    'is a number from 1 to 12 representing the month of the year.',
    'is a number from 1 to 31 representing the day of the month.',
  ],
  DATEDIF: [
    'start_date, end_date, unit',
    'Calculates the number of days, months, or years between two dates.',
    'is a date that represents the first, or starting, date of the period.',
    'is a date that represents the last, or ending, date of the period.',
    'is the type of information you want returned: "Y", "M", "D", "MD", "YM" or "YD".',
  ],
  DATEVALUE: [
    'date_text',
    'Converts a date in the form of text to a number that represents the date in Sheets date-time code.',
    "is text that represents a date in a Sheets date format, between 1/1/1900 or 1/1/1904 (depending on the workbook's date system) and 12/31/9999.",
  ],
  DAY: ['serial_number', 'Returns the day of the month, a number from 1 to 31.', SERIAL],
  DAYS: [
    'end_date, start_date',
    'Returns the number of days between the two dates.',
    'start_date and end_date are the two dates between which you want to know the number of days.',
    'start_date and end_date are the two dates between which you want to know the number of days.',
  ],
  DAYS360: [
    'start_date, end_date, [method]',
    'Returns the number of days between two dates based on a 360-day year (twelve 30-day months).',
    'start_date and end_date are the two dates between which you want to know the number of days.',
    'start_date and end_date are the two dates between which you want to know the number of days.',
    'is a logical value specifying the calculation method: U.S. (NASD) = FALSE or omitted; European = TRUE.',
  ],
  EDATE: [
    'start_date, months',
    'Returns the serial number of the date that is the indicated number of months before or after the start date.',
    'is a serial date number that represents the start date.',
    'is the number of months before or after start_date.',
  ],
  EOMONTH: [
    'start_date, months',
    'Returns the serial number of the last day of the month before or after a specified number of months.',
    'is a serial date number that represents the start date.',
    'is the number of months before or after the start_date.',
  ],
  HOUR: [
    'serial_number',
    'Returns the hour as a number from 0 (12:00 A.M.) to 23 (11:00 P.M.).',
    'is a number in the date-time code used by Sheets, or text in time format, such as 16:48:00 or 4:48:00 PM.',
  ],
  ISOWEEKNUM: [
    'date',
    'Returns the ISO week number in the year for a given date.',
    'is the date-time code used by Sheets for date and time calculation.',
  ],
  MINUTE: [
    'serial_number',
    'Returns the minute, a number from 0 to 59.',
    'is a number in the date-time code used by Sheets or text in time format, such as 16:48:00 or 4:48:00 PM.',
  ],
  MONTH: [
    'serial_number',
    'Returns the month, a number from 1 (January) to 12 (December).',
    SERIAL,
  ],
  NETWORKDAYS: [
    'start_date, end_date, [holidays]',
    'Returns the number of whole workdays between two dates.',
    'is a serial date number that represents the start date.',
    'is a serial date number that represents the end date.',
    HOLIDAYS,
  ],
  'NETWORKDAYS.INTL': [
    'start_date, end_date, [weekend], [holidays]',
    'Returns the number of whole workdays between two dates with custom weekend parameters.',
    'is a serial date number that represents the start date.',
    'is a serial date number that represents the end date.',
    WEEKEND,
    HOLIDAYS,
  ],
  NOW: ['', 'Returns the current date and time formatted as a date and time.'],
  SECOND: [
    'serial_number',
    'Returns the second, a number from 0 to 59.',
    'is a number in the date-time code used by Sheets or text in time format, such as 16:48:23 or 4:48:47 PM.',
  ],
  TIME: [
    'hour, minute, second',
    'Converts hours, minutes and seconds given as numbers to a Sheets serial number, formatted with a time format.',
    'is a number from 0 to 23 representing the hour.',
    'is a number from 0 to 59 representing the minute.',
    'is a number from 0 to 59 representing the second.',
  ],
  TIMEVALUE: [
    'time_text',
    'Converts a text time to a Sheets serial number for a time, a number from 0 (12:00:00 AM) to 0.999988426 (11:59:59 PM). Format the number with a time format after entering the formula.',
    'is a text string that gives a time in any one of the Sheets time formats (date information in the string is ignored).',
  ],
  TODAY: ['', 'Returns the current date formatted as a date.'],
  WEEKDAY: [
    'serial_number, [return_type]',
    'Returns a number from 1 to 7 identifying the day of the week of a date.',
    'is a number that represents a date.',
    'is a number: for Sunday=1 through Saturday=7, use 1; for Monday=1 through Sunday=7, use 2; for Monday=0 through Sunday=6, use 3.',
  ],
  WEEKNUM: [
    'serial_number, [return_type]',
    'Returns the week number in the year.',
    'is the date-time code used by Sheets for date and time calculation.',
    'is a number (1 or 2) that determines the type of the return value.',
  ],
  WORKDAY: [
    'start_date, days, [holidays]',
    'Returns the serial number of the date before or after a specified number of workdays.',
    'is a serial date number that represents the start date.',
    'is the number of nonweekend and non-holiday days before or after start_date.',
    HOLIDAYS,
  ],
  'WORKDAY.INTL': [
    'start_date, days, [weekend], [holidays]',
    'Returns the serial number of the date before or after a specified number of workdays with custom weekend parameters.',
    'is a serial date number that represents the start date.',
    'is the number of nonweekend and non-holiday days before or after start_date.',
    WEEKEND,
    HOLIDAYS,
  ],
  YEAR: [
    'serial_number',
    'Returns the year of a date, an integer in the range 1900 - 9999.',
    SERIAL,
  ],
  YEARFRAC: [
    'start_date, end_date, [basis]',
    'Returns the year fraction representing the number of whole days between start_date and end_date.',
    'is a serial date number that represents the start date.',
    'is a serial date number that represents the end date.',
    'is the type of day count basis to use.',
  ],
};
