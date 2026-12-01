export default function Privacy() {
  return (
    <div className="min-h-screen bg-cream">
      {/* Nav */}
      <div className="flex items-center justify-between px-6 py-5 border-b border-sand/40">
        <a
          href="/"
          className="font-sans text-xs tracking-widest uppercase text-charcoal-soft hover:text-charcoal transition-colors"
        >
          Back
        </a>
        <a href="/" className="font-serif text-lg tracking-widest text-charcoal hover:opacity-70 transition-opacity">MEETHA</a>
        <div className="w-12" />
      </div>

      <div className="max-w-2xl mx-auto px-6 py-16 space-y-10">
        <div>
          <p className="font-sans text-xs tracking-[0.2em] uppercase text-gold mb-4">Legal</p>
          <h1 className="font-serif font-light text-3xl text-charcoal mb-2">Privacy Policy</h1>
          <p className="font-sans text-xs text-charcoal-soft">Updated December 1, 2026</p>
        </div>

        <div className="space-y-8 font-sans font-light text-sm text-charcoal-soft leading-relaxed">
          <section className="space-y-3">
            <h2 className="font-serif text-lg text-charcoal">1. Who we are</h2>
            <p>
              Meetha ("Meetha," "we," "our," or "us") is a content creation tool operated at meetha.studio. We help creators generate cinematic images, hooks, and captions tuned to their aesthetic. Questions about this policy can be sent to hello@meetha.studio.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-serif text-lg text-charcoal">2. What we collect</h2>
            <p>We collect only what is necessary to provide the service:</p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>Your email address, used to send you a sign-in link and to identify your account.</li>
              <li>Your display name, if you choose to provide one.</li>
              <li>Reference images you choose to upload, plus the visual preferences the images are used to identify.</li>
              <li>Portrait photos you choose to submit for a personal model, details about your appearance derived from those photos, and a record of your agreement to that processing.</li>
              <li>Generated images and captions created through the service, stored so you can access your history.</li>
              <li>Voice recordings you choose to submit for transcription and use in creating content.</li>
              <li>Usage data such as the number of generations you have made and your current plan tier.</li>
              <li>Basic analytics data (page views, session counts) collected via Umami, a privacy-focused analytics tool that does not use cookies or track individuals across sites.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="font-serif text-lg text-charcoal">3. How we use your data</h2>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>To provide and improve the service.</li>
              <li>To send you sign-in links and, if you opt in, product updates.</li>
              <li>To process payments through Stripe. We do not store your payment card details.</li>
              <li>To analyze aggregate usage patterns so we can make the product better.</li>
            </ul>
            <p>We do not sell your data. If you opt in to portrait training, Fal.ai uses your photos to create a personal model for you. You can use Meetha without submitting photos. We do not use your photos to train a general Meetha model for other users.</p>
          </section>

          <section className="space-y-3">
            <h2 className="font-serif text-lg text-charcoal">4. Third-party services</h2>
            <p>We use the following third-party services to operate Meetha:</p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li><strong>Supabase</strong>: authentication and database hosting.</li>
              <li><strong>Fal.ai</strong>: Portrait photos and a training label are sent to Fal.ai when you request a personal model. Image and video prompts and any images needed for the requested generation are also sent to Fal.ai.</li>
              <li><strong>OpenAI</strong>: OpenAI analyzes the reference images you submit for calibration. It also uses inputs such as your aesthetic profile, scene choice, or transcript to help generate captions, hooks, and other text.</li>
              <li><strong>Manus Forge</strong>: processes up to two photos for appearance analysis as part of personal portrait setup, and processes a recording if you ask for transcription.</li>
              <li><strong>Resend</strong>: transactional email delivery.</li>
              <li><strong>Stripe</strong>: payment processing.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="font-serif text-lg text-charcoal">5. Cookies and tracking</h2>
            <p>
              We use a single session cookie to keep you signed in. This cookie is strictly necessary for the service to function and does not track you across other websites. We do not use advertising cookies or third-party tracking pixels.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-serif text-lg text-charcoal">6. Data retention</h2>
            <p>
              We retain account data while your account is active. In-app account deletion removes your account and its app records. Stored media, provider-held copies and model files may require separate removal. Contact hello@meetha.studio to request deletion of those files and get confirmation of what was removed. We may retain records when required by law. This update does not reduce the commitments that applied when your data was collected or your rights under applicable law.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-serif text-lg text-charcoal">7. Your rights</h2>
            <p>
              You have the right to access, correct, or delete your personal data at any time. You can start account deletion in Profile settings. For stored media, personal model removal, or other data requests, contact us at hello@meetha.studio.
            </p>
            <p>
              If you are located in the European Economic Area or the United Kingdom, you have additional rights under GDPR including the right to data portability and the right to lodge a complaint with your local supervisory authority.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-serif text-lg text-charcoal">8. Children</h2>
            <p>
              Meetha is not directed at children under the age of 13. We do not knowingly collect personal data from children. If you believe a child has provided us with their data, contact us at hello@meetha.studio and we will delete it promptly.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-serif text-lg text-charcoal">9. Changes to this policy</h2>
            <p>
              We may update this policy from time to time. When we do, we will update the effective date at the top and, for material changes, notify you by email. Continued use of the service after changes constitutes acceptance of the updated policy.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-serif text-lg text-charcoal">10. Contact</h2>
            <p>
              For privacy questions or data requests, email us at hello@meetha.studio.
            </p>
          </section>
        </div>
      </div>

      <footer className="py-8 px-6 border-t border-sand/30 text-center">
        <p className="font-sans text-xs text-charcoal-soft/50 tracking-wide">
          meetha.studio &nbsp;&middot;&nbsp;{" "}
          <a href="/terms" className="hover:text-charcoal transition-colors">Terms</a>
          &nbsp;&middot;&nbsp;
          <a href="/privacy" className="hover:text-charcoal transition-colors">Privacy</a>
        </p>
      </footer>
    </div>
  );
}
