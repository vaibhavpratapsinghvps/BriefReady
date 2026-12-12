export interface SampleRequestOption {
  id: string;
  label: string;
  description: string;
  text: string;
}

export const SAMPLE_REQUESTS: SampleRequestOption[] = [
  {
    id: 'vague-conflict',
    label: 'Sample 1: Vague Terms + Deadline Conflict',
    description: 'Tests subjective design words, conflicting dates, and missing hosting/catalog details.',
    text: `Hi, we need a modern e-commerce website for our organic skincare brand by March 15, 2027. Users must be able to filter products by skin type and pay via Stripe. Keep the checkout simple and professional. We want to launch ASAP, ideally within 3 weeks from today, and our budget is $4,000. We will provide all product photos and copy, and your team handles design, development, and deployment.`,
  },
  {
    id: 'clear-spec',
    label: 'Sample 2: Well-Specified Website',
    description: 'Tests concrete deliverables, stack, fixed deadline, and clear responsibility split.',
    text: `Build a 4-page static marketing website (Home, Services, About, Contact) in Next.js and Tailwind CSS for Apex Plumbing. Contact form must submit to Formspree. Delivery deadline is February 20, 2027. Fixed budget is $2,500. Client will supply logo, brand colors, and all page text by January 15, 2027. Vendor handles design, coding, and Vercel deployment.`,
  },
  {
    id: 'zero-deliverables',
    label: 'Sample 3: Problem Only (No Deliverables)',
    description: 'Tests zero-deliverable protection so AI assumptions do not become confirmed checklist tasks.',
    text: `Our customer support team is overwhelmed with repetitive emails about order tracking and refunds. We have a ₹2,50,000 budget for Q1 2027 and want to reduce ticket volume by half.`,
  },
];
