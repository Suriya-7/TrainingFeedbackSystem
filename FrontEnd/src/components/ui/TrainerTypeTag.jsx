// Small chip that marks a trainer who is NOT an employee.
function TrainerTypeTag({ type, className = "" }) {
  if (type !== "EXTERNAL") return null;
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-600/20 ${className}`}
    >
      External
    </span>
  );
}

export default TrainerTypeTag;
