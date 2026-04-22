export interface Source {
  url: string;
  title?: string;
  domain?: string;
}

export interface Story {
  title: string;
  summary: string;
  detail: string;
  tag?: string;
  sources?: Source[];
}

export interface CategoryData {
  stories: Story[];
}

export interface Edition {
  id: string;
  date: string;
  headline: string;
  market: CategoryData;
  economy: CategoryData;
  culture: CategoryData;
  created_at: string;
}
