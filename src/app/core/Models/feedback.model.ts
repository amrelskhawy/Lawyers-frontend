export type FeedbackStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

/** Public shape — no email/phone, only what's safe to show on the homepage. */
export interface IPublicFeedback {
  id: string;
  name: string;
  message: string;
  rating: number | null;
  createdAt: string;
}

/** Full shape returned to admins/moderators. */
export interface IFeedback extends IPublicFeedback {
  email: string;
  phone: string;
  status: FeedbackStatus;
  reviewedById: string | null;
  reviewedBy?: { id: string; name: string } | null;
  reviewedAt: string | null;
  updatedAt: string;
}

export interface ICreateFeedback {
  name: string;
  email: string;
  phone: string;
  message: string;
  rating?: number;
}
