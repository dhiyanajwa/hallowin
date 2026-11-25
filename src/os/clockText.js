// Pure clock text formatting. No DOM. Month and day are constants (Oct 31);
// only the time comes from the date.

const DATE_TEXT = 'Oct 31';
const ISO = '10-31';

/**
 * @param {Date} date
 * @param {{hour12?: boolean}} [opts] hour12 defaults to true
 * @returns {{time: string, dateText: string, iso: string}}
 */
export function formatClock(date, { hour12 = true } = {}) {
  let time = '--:--';
  if (date instanceof Date && !Number.isNaN(date.getTime())) {
    const h = date.getHours();
    const m = String(date.getMinutes()).padStart(2, '0');
    if (hour12) {
      time = `${h % 12 === 0 ? 12 : h % 12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
    } else {
      time = `${String(h).padStart(2, '0')}:${m}`;
    }
  }
  return { time, dateText: DATE_TEXT, iso: ISO };
}
