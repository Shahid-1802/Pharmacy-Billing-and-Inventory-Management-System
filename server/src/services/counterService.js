import { Counter } from '../models/index.js';
import { getIndianFY } from '../utils/dateUtils.js';

export async function getNextSequence(prefix, date = new Date(), session = null, padLength = 4) {
  const fy = getIndianFY(date);
  const key = `${prefix}_${fy}`;
  const doc = await Counter.findOneAndUpdate(
    { key },
    { $inc: { seq: 1 } },
    { new: true, upsert: true, session }
  );
  return {
    fy,
    seq: doc.seq,
    formatted: `${prefix}/${fy}/${String(doc.seq).padStart(padLength, '0')}`,
  };
}
