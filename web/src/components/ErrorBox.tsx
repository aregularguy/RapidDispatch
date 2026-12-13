interface ErrorBoxProps {
  title?: string;
  message: string;
}

export function ErrorBox({ title, message }: ErrorBoxProps) {
  return (
    <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
      {title && <p className="font-medium">{title}</p>}
      <p>{message}</p>
    </div>
  );
}
