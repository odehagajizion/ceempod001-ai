import { Icon } from '@/components/icons/Icon';
import { JOIN_URLS } from '../content/navigation';
import { RegistrationNote } from '../RegistrationNote';

/**
 * The two account categories. Learner and Builder describe how an Individual takes part; they are not account types.
 * Each button opens that category's registration form. An organisation can register (it waits for review), but its
 * tools do not exist in the app yet, and this section says so: do not describe them as available until they are.
 */
export function AccountsSection() {
  return (
    <section className="sec accounts" id="join">
      <div className="wrap">
        <div className="sec-head">
          <span className="eyebrow">Who Ceempod is for</span>
          <h2>One ecosystem. Two ways to participate.</h2>
          <p className="lead">People grow by doing meaningful work. Organisations grow by engaging the people who will do it next. Ceempod brings them into the same ecosystem.</p>
          <RegistrationNote />
        </div>
        <div className="acc">
          <article className="card acc-card" aria-labelledby="join-individual">
            <span className="ic"><Icon name="users" /></span>
            <div>
              <h3 id="join-individual">Individual</h3>
              <p className="sys-tag">Learners and Builders</p>
            </div>
            <p className="p">Join as an Individual if you want to develop your capabilities, gain practical experience, collaborate with others and turn your interests into meaningful work.</p>
            <ul className="checks">
              <li><span className="tick"><Icon name="check" /></span>Set learning goals and put new skills into practice.</li>
              <li><span className="tick"><Icon name="check" /></span>Join a Pod, or start one around your own idea.</li>
              <li><span className="tick"><Icon name="check" /></span>Work with people from complementary disciplines.</li>
              <li><span className="tick"><Icon name="check" /></span>Take on responsibilities in shared, practical work.</li>
              <li><span className="tick"><Icon name="check" /></span>Build evidence of what you contributed and learned.</li>
            </ul>
            <p className="sm"><b>Made for</b> university students, graduates and emerging professionals, and open to skilled contributors and aspiring entrepreneurs at any stage.</p>
            <p className="note">Learner and Builder describe how you take part, not separate accounts. You can be both, and move between them as you grow.</p>
            <a className="btn btn-primary" href={JOIN_URLS.individual}>Join as an Individual <Icon name="arrow" /></a>
          </article>
          <article className="card acc-card" aria-labelledby="join-organisation">
            <span className="ic"><Icon name="brief" /></span>
            <div>
              <h3 id="join-organisation">Organisation</h3>
              <p className="sys-tag">Companies, Startups, NGOs and Institutions</p>
            </div>
            <p className="p">Join as an Organisation if you want to engage emerging talent, support practical experience and create opportunities through projects, partnerships and collaboration.</p>
            <p className="lbl">What we are building towards:</p>
            <ul className="checks">
              <li><span className="tick"><Icon name="flag" /></span>Bringing forward relevant projects and challenges.</li>
              <li><span className="tick"><Icon name="flag" /></span>Supporting practical experience and professional development.</li>
              <li><span className="tick"><Icon name="flag" /></span>Meeting emerging talent through the work they do.</li>
              <li><span className="tick"><Icon name="flag" /></span>Exploring partnerships on causes, communities and ideas that matter.</li>
              <li><span className="tick"><Icon name="flag" /></span>Collaborating with individuals and the wider ecosystem.</li>
            </ul>
            <p className="note">Organisations register through a contact person and are reviewed before they take part. Organisation tools are in development and will be introduced in stages.</p>
            <a className="btn btn-secondary" href={JOIN_URLS.organisation}>Join as an Organisation <Icon name="arrow" /></a>
          </article>
        </div>
      </div>
    </section>
  );
}
