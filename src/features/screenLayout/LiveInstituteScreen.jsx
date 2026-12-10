import InstituteScreen from './InstituteScreen';
import { useScreenLayout } from './screenLayout';
import { examInitials, resolveAssetUrl } from '../exams/examData';

// Screen 7 inside TestEngine: loads the exam's saved layout (layoutId) and institute branding,
// then renders it with the engine's own state and handlers (passed as props).
export default function LiveInstituteScreen({ layoutId, exam, ...props }) {
  const { layout, branding } = useScreenLayout(layoutId);
  return (
    <InstituteScreen
      layout={layout}
      branding={branding}
      logoSrcs={[exam?.image_url, branding.logoUrl].filter(Boolean).map(resolveAssetUrl)}
      logoText={exam?.name ? examInitials(exam.name) : ''}
      {...props} />
  );
}
