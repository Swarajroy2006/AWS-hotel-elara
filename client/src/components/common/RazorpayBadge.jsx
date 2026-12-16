export default function RazorpayBadge({ className = '' }) {
  return (
    <a
      href="https://razorpay.com/"
      target="_blank"
      rel="noopener noreferrer"
      referrerPolicy="origin"
      aria-label="Razorpay payment gateway"
      className={`inline-flex ${className}`}
    >
      <img
        src="https://badges.razorpay.com/badge-light.png"
        alt="Razorpay | Payment Gateway | Neobank"
        width={113}
        height={45}
        className="h-[45px] w-[113px] object-contain"
        loading="lazy"
      />
    </a>
  );
}
