import { UIProvider } from './ui/ui';
import Header from './components/Header';
import ExplorerSection from './components/ExplorerSection';
import About from './components/About';
import Residences from './components/Residences';
import Amenities from './components/Amenities';
import Gallery from './components/Gallery';
import CityMapSection from './components/CityMapSection';
import Location from './components/Location';
import Team from './components/Team';
import Contact from './components/Contact';
import Footer from './components/Footer';

export default function App() {
  return (
    <UIProvider>
      <Header />
      <ExplorerSection />
      <About />
      <Residences />
      <Amenities />
      <Gallery />
      <CityMapSection />
      <Location />
      <Team />
      <Contact />
      <Footer />
    </UIProvider>
  );
}
