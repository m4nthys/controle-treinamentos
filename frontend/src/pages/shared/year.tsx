import { createContext, useContext, useState, type ReactNode } from 'react';
import { currentYear } from '../../lib/format';
import { Muted, Row, Select } from '../../ui';

// O ano escolhido vale para todas as telas de progresso.
const YearContext = createContext<[number, (year: number) => void]>([0, () => {}]);

export function YearProvider({ children }: { children: ReactNode }) {
  return <YearContext value={useState(currentYear)}>{children}</YearContext>;
}

export const useYear = () => useContext(YearContext);

export function YearSelect({ years }: { years: number[] | undefined }) {
  const [year, setYear] = useYear();
  const options = [...new Set([...(years ?? []), year])].sort((a, b) => b - a);
  return (
    <Row nowrap>
      <Muted small>Ano</Muted>
      <Select
        aria-label="Ano"
        value={String(year)}
        onChange={(v) => setYear(Number(v))}
        options={options.map((y) => ({ value: String(y), label: String(y) }))}
      />
    </Row>
  );
}
