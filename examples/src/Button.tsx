// Synthetic fixture: a React button with literal styles and Tailwind arbitrary values.
export function Button({ label }: { label: string }) {
  return (
    <button
      className="bg-[#FD5603] text-[15px] p-[10px] rounded-[8px] hover:bg-[#0a0a0a] font-[500]"
      style={{ padding: 12, borderRadius: 3, fontWeight: 700, color: '#D00000', margin: '0 8px' }}
    >
      {label}
    </button>
  );
}
