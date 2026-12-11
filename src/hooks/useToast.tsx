import { useEffect, useState } from 'react';

export function useToast() {
  const [msg, setMsg] = useState('');
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!msg) return;
    setShow(true);
    const id = setTimeout(() => setShow(false), 3200);
    return () => clearTimeout(id);
  }, [msg]);

  const toast = (text: string) => {
    setMsg(text);
  };

  return { msg, show, toast };
}

export function Toast({ msg, show }: { msg: string; show: boolean }) {
  return (
    <div className={`toast ${show ? 'show' : ''}`} role="status">
      {msg}
    </div>
  );
}
