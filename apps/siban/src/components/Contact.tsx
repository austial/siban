import { PROJECT } from '../data/project';
import { waLink } from '../ui/enquiry';
import { useUI } from '../ui/ui';
import { Icon } from '@austial/city3d-react';
import EnquiryForm from './EnquiryForm';

export default function Contact() {
  const { openEnquiry } = useUI();
  return (
    <section className="section contact" id="contact">
      <div className="wrap two-col">
        <div>
          <p className="eyebrow">Visit · Enquire · Download</p>
          <h2>Step into the multiverse</h2>
          <p>Book a site visit or ask about a specific home. Our sales team replies on WhatsApp, phone or email.</p>
          <div className="contact-lines">
            <a href={PROJECT.phoneHref}><Icon name="phone" />{PROJECT.phone}<Icon name="arrowRight" size={16} className="go" /></a>
            <a href={`mailto:${PROJECT.email}`}><Icon name="mail" />{PROJECT.email}<Icon name="arrowRight" size={16} className="go" /></a>
            <a href={waLink('Hello Siban team, I’d like to know more about Siban, GIFT City.')} target="_blank" rel="noopener"><Icon name="whatsapp" />WhatsApp the sales team<Icon name="arrowRight" size={16} className="go" /></a>
          </div>
          <h3 className="mt">Brochures</h3>
          <div className="brochures">
            {PROJECT.brochures.map((b) => (
              <button className="brochure" key={b.id} aria-label={`Download ${b.title} (${b.size})`} onClick={() => openEnquiry({ brochure: b.id })}>
                <span className="pdf">PDF</span>
                <span><b>{b.title}</b><small>{b.desc} · {b.size}</small></span>
                <Icon name="download" className="dl" />
              </button>
            ))}
          </div>
        </div>
        <div className="form-card">
          <EnquiryForm />
        </div>
      </div>
    </section>
  );
}
