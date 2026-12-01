import { createContext, useContext } from 'react';
import type { HostelInfo, OrderDTO, SlotDTO, Student } from '@shared/types';

export interface StudentCtx {
  student: Student;
  hostel: HostelInfo | undefined;
  isScholar: boolean;
  slots: SlotDTO[];
  orders: OrderDTO[];
  loadingSlots: boolean;
}

export const StudentContext = createContext<StudentCtx | null>(null);

export function useStudent(): StudentCtx {
  const v = useContext(StudentContext);
  if (!v) throw new Error('useStudent outside StudentApp');
  return v;
}
