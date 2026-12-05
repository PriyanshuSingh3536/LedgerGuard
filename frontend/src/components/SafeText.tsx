import { cleanText } from '../utils/sanitize';

export default function SafeText({ value }: { value?: string | null }) {
  return <>{cleanText(value ?? '')}</>;
}