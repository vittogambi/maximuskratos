import { StartView } from '@/components/ikigai/start-view';
import { PreloadStill } from '@/components/still-picture';
import { IKIGAI_HERO_SIZES, LANDING_IMAGES } from '@/lib/assets';

export default function IkigaiStartPage() {
  return (
    <>
      <PreloadStill srcSet={LANDING_IMAGES.ikigaiHeroAvif} sizes={IKIGAI_HERO_SIZES} />
      <StartView />
    </>
  );
}
