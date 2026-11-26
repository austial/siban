import { PROJECT } from '../data/project';
import { waLink } from '../ui/enquiry';
import { useUI } from '../ui/ui';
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
            <a href={PROJECT.phoneHref}>{PROJECT.phone}</a>
            <a href={`mailto:${PROJECT.email}`}>{PROJECT.email}</a>
            <a href={waLink('Hello Siban team, I’d like to know more about Siban, GIFT City.')} target="_blank" rel="noopener">WhatsApp us</a>
          </div>
          <h3 className="mt">Brochures</h3>
          <div className="brochures">
            {PROJECT.brochures.map((b) => (
              <button className="brochure" key={b.id} onClick={() => openEnquiry({ brochure: b.id })}>
                <span className="pdf">PDF</span>
                <span><b>{b.title}</b><small>{b.desc} · {b.size}</small></span>
                <span className="dl">↓</span>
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
