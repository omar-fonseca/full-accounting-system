// Header lo maneja el MainLayout. No importarlo aquí para evitar duplicados.
import Hero from './components/Hero';
import AdminSection from './components/AdminSection';
import BrandMotionSection from './components/BrandMotionSection';
import Info from './components/Info';
import Testimonials from './components/Testimonials';

function HomePage() {
  return (
    <div className="home-page">
      <Hero />
      <AdminSection />
      <BrandMotionSection />
      <Info />
      <Testimonials />
    </div>
  );
}

export default HomePage;
