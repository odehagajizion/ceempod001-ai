import { Icon } from '@/components/icons/Icon';
import { FAQ_ITEMS } from './content/faq';

// Native <details>/<summary> accordion (no JavaScript), as on the legacy page (lines 709-727).
export function FaqSection() {
  return (
    <section className="sec soft" id="faq">
      <div className="wrap">
        <div className="sec-head"><h2>Frequently Asked Questions</h2></div>
        <div className="faqs">
          {FAQ_ITEMS.map((item) => (
            <details key={item.question} className="faq" open={item.openByDefault}>
              <summary>{item.question}<span className="fq-i"><Icon name="plus" /></span></summary>
              <p>{item.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
