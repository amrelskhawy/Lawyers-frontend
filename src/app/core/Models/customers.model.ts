export interface ICustomers {
  success: boolean;
  message: string;
  data: IDataCustomer;
}

export interface IDataCustomer {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  location: string;
  agencyNumber?: string | null;
  nationalId?: string | null;
  nationality?: string | null;
  _count?: { cases: number; bookings: number; lawyerFeesContracts: number };
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}
