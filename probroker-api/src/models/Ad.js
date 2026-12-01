const mongoose = require('mongoose');

// In-feed ad cards shown between property cards on the public site (admin: /admin/ads).
// placements: which kind of page shows it ('listing', 'landing', 'society'); empty = every kind.
// cities, start_date, end_date: no longer used to pick ads (publicAds ignores them); kept so old
// documents still load. An active ad shows in every city, every day.
const AdSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  title: { type: String, default: '' }, // optional ad name (admin list, picture alt text)
  subtitle: { type: String, default: '' },
  image_url: { type: String, required: true },
  link_url: { type: String, required: true },
  cta_text: { type: String, default: 'Know More' },
  placements: { type: [String], default: [] },
  // Where on the page: 'feed' (wide banner between property cards) or 'sidebar' (square, right
  // side). Empty = both (ads saved before this field existed).
  positions: { type: [String], default: [] },
  cities: { type: [String], default: [] },
  priority: { type: Number, default: 0 },
  start_date: { type: String, default: '' },
  end_date: { type: String, default: '' },
  is_active: { type: Boolean, default: true, index: true },
  clicks: { type: Number, default: 0 },
  createdAt: { type: String },
  updatedAt: { type: String },
}, { collection: 'ads', versionKey: false, timestamps: false });

module.exports = mongoose.model('Ad', AdSchema);
