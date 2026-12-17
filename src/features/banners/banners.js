// Slides of the home page banner. The admin's list (Home Banners page) replaces
// these built-in ones; a slide with no heading shows its picture alone.
export const DEFAULT_BANNERS = [
  {
    title: 'Master Typing & Stenography',
    subtitle: "India's Most Trusted Platform",
    description: 'Practice with real exam patterns and compete with thousands of aspirants',
    image: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=1920&q=80',
  },
  {
    title: 'Live Tests & Rankings',
    subtitle: 'Compete at All India Level',
    description: 'Take live tests and see your real-time ranking among all participants',
    image: 'https://images.unsplash.com/photo-1560439514-e960a3ef5019?w=1920&q=80',
  },
  {
    title: 'SSC, Court & Police Exams',
    subtitle: 'Exam-Oriented Practice',
    description: 'Prepare for SSC Steno, Court Steno, Delhi Police and State exams',
    image: 'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?w=1920&q=80',
  },
];

export const parseBanners = (value) => {
  try {
    const list = JSON.parse(value || '[]');
    return Array.isArray(list) ? list.filter((b) => b && b.image) : [];
  } catch {
    return [];
  }
};

export const slidesFrom = (value) => {
  const own = parseBanners(value).filter((b) => b.active !== false);
  return own.length ? own : DEFAULT_BANNERS;
};
