// A date is a calendar day, not an instant. The app uses India Standard Time.
export const slots = ['Morning (fasting)', 'After breakfast', 'After lunch', 'After dinner'];
export const todayIST = (now = new Date()) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
}).format(now);
export function isDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const time = Date.parse(date + 'T00:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === date && date >= '0001-01-01';
}
export function validateDate(date, today = todayIST()) {
  if (!isDate(date)) return 'Please enter a valid date.';
  if (date > today) return 'Date cannot be in the future.';
  return null;
}
export function validateReading(input = {}, today = todayIST()) {
  const {date, slot, value} = input;
  if (value === undefined || value === null || value === '') return 'Please enter a glucose value.';
  if (!Number.isInteger(value) || value < 40 || value > 600) return 'Value must be between 40 and 600 mg/dl as a whole number.';
  if (!slots.includes(slot)) return 'Please select a valid time slot.';
  return validateDate(date, today);
}
export function ranges(date) {
  if (!isDate(date)) throw new Error('Invalid date');
  const start = date.slice(0, 7) + '-01';
  const prevEnd = new Date(start + 'T00:00:00Z');
  prevEnd.setUTCDate(0);
  const end = prevEnd.toISOString().slice(0, 10);
  return {daily: {from: date, to: date}, monthToDate: {from: start, to: date},
    previousMonth: {from: end.slice(0, 7) + '-01', to: end}};
}
export function summarize(readings) {
  if (!readings.length) return {highest:null, lowest:null, average:null, count:0};
  const values = readings.map(r => Number(r.value));
  return {highest:Math.max(...values), lowest:Math.min(...values),
    average: Math.round(values.reduce((a,b)=>a+b,0) / values.length * 10)/10, count:values.length};
}
export function validateSignup({name,email,password} = {}) {
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 100) return 'Enter a name of 1–100 characters.';
  if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Enter a valid email address.';
  if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 72) return 'Use a password of at least 8 characters and at most 72 bytes.';
  return null;
}
