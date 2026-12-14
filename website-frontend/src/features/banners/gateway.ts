import { NormalizedApiError } from '../../api/errors';

export interface BannerItem {
  id: string;
  imageUrl: string;
  order?: number;
  isActive?: boolean;
  updatedAt?: string;
}

export interface BannerGateway {
  listBanners(): Promise<BannerItem[]>;
  addBanner(file: File): Promise<BannerItem>;
  replaceBanner(id: string, file: File): Promise<BannerItem>;
  deleteBanner(id: string): Promise<void>;
}

export class MockBannerGateway implements BannerGateway {
  private banners: BannerItem[] = [
    {
      id: 'bn-1',
      imageUrl:
        'https://images.unsplash.com/photo-1574345389476-88d40a02bce0?q=80&w=800&auto=format&fit=crop',
      order: 1,
      isActive: true,
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'bn-2',
      imageUrl:
        'https://images.unsplash.com/photo-1542013936693-884638332954?q=80&w=800&auto=format&fit=crop',
      order: 2,
      isActive: true,
      updatedAt: new Date().toISOString(),
    },
  ];

  private async simulateNetworkDelay(ms: number = 300) {
    if (import.meta.env.MODE === 'test') return;
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async listBanners(): Promise<BannerItem[]> {
    await this.simulateNetworkDelay();
    return [...this.banners];
  }

  async addBanner(file: File): Promise<BannerItem> {
    await this.simulateNetworkDelay(800);

    if (this.banners.length >= 3) {
      throw new NormalizedApiError(
        'CONFLICT',
        'Maximum 3 banners are allowed. Delete or replace an existing banner.'
      );
    }

    const newBanner: BannerItem = {
      id: `bn-${Date.now()}`,
      imageUrl: URL.createObjectURL(file), // create fake URL for preview in mock
      order: this.banners.length + 1,
      isActive: true,
      updatedAt: new Date().toISOString(),
    };

    this.banners.push(newBanner);
    return newBanner;
  }

  async replaceBanner(id: string, file: File): Promise<BannerItem> {
    await this.simulateNetworkDelay(800);

    const index = this.banners.findIndex((b) => b.id === id);
    if (index === -1) {
      throw new NormalizedApiError('NOT_FOUND', 'Banner not found.');
    }

    const updatedBanner: BannerItem = {
      ...this.banners[index],
      imageUrl: URL.createObjectURL(file), // update fake URL
      updatedAt: new Date().toISOString(),
    };

    this.banners[index] = updatedBanner;
    return updatedBanner;
  }

  async deleteBanner(id: string): Promise<void> {
    await this.simulateNetworkDelay(800);

    const index = this.banners.findIndex((b) => b.id === id);
    if (index === -1) {
      throw new NormalizedApiError('NOT_FOUND', 'Banner not found.');
    }

    if (this.banners.length <= 1) {
      throw new NormalizedApiError('CONFLICT', 'At least one banner must remain active.');
    }

    this.banners.splice(index, 1);
  }
}

import { apiGet, apiUpload, apiUploadPut, apiDelete } from '../../api/helpers';

export interface BackendBanner {
  _id: string;
  image: { url: string; publicId: string };
  displayOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

const mapBanner = (b: BackendBanner): BannerItem => ({
  id: b._id,
  imageUrl: b.image.url,
  order: b.displayOrder,
  isActive: b.isActive,
  updatedAt: b.updatedAt,
});

export class ApiBannerGateway implements BannerGateway {
  async listBanners(): Promise<BannerItem[]> {
    const data = await apiGet<{ banners: BackendBanner[] }>('/banners');
    return data.banners.map(mapBanner);
  }

  async addBanner(file: File): Promise<BannerItem> {
    const formData = new FormData();
    formData.append('file', file);
    const data = await apiUpload<{ banner: BackendBanner }>('/banners', formData);
    return mapBanner(data.banner);
  }

  async replaceBanner(id: string, file: File): Promise<BannerItem> {
    const formData = new FormData();
    formData.append('file', file);
    const data = await apiUploadPut<{ banner: BackendBanner }>(`/banners/${id}`, formData);
    return mapBanner(data.banner);
  }

  async deleteBanner(id: string): Promise<void> {
    await apiDelete<void>(`/banners/${id}`);
  }
}

// The mock adapter (MockBannerGateway) must only be injected by tests.
export const bannerGateway: BannerGateway = new ApiBannerGateway();
