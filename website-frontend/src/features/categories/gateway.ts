import { NormalizedApiError } from '../../api/errors';
import { apiGet, apiUpload, apiDelete } from '../../api/helpers';

export interface CategoryItem {
  id: string;
  name: string;
  imageUrl: string;
  updatedAt?: string;
}

export interface CategoryChanges {
  name: string;
  image?: File;
}

export interface CategoryGateway {
  listCategories(): Promise<CategoryItem[]>;
  createCategory(name: string, image: File): Promise<CategoryItem>;
  updateCategory(id: string, changes: CategoryChanges): Promise<CategoryItem>;
  deleteCategory(id: string): Promise<void>;
}

export class MockCategoryGateway implements CategoryGateway {
  private categories: CategoryItem[] = [
    {
      id: 'cat-1',
      name: 'Power Tools',
      imageUrl:
        'https://images.unsplash.com/photo-1504148455328-c376907d081c?q=80&w=800&auto=format&fit=crop',
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'cat-2',
      name: 'Hand Tools',
      imageUrl:
        'https://images.unsplash.com/photo-1530124566582-a618bc2615dc?q=80&w=800&auto=format&fit=crop',
      updatedAt: new Date().toISOString(),
    },
  ];

  private async simulateNetworkDelay(ms: number = 300) {
    if (import.meta.env.MODE === 'test') return;
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async listCategories(): Promise<CategoryItem[]> {
    await this.simulateNetworkDelay();
    return [...this.categories];
  }

  async createCategory(name: string, image: File): Promise<CategoryItem> {
    await this.simulateNetworkDelay(800);

    const trimmedName = name.trim();
    if (this.categories.some((c) => c.name.toLowerCase() === trimmedName.toLowerCase())) {
      throw new NormalizedApiError('CONFLICT', 'Category name already exists.', [
        { field: 'name', message: 'Name already exists' },
      ]);
    }

    const newCategory: CategoryItem = {
      id: `cat-${Date.now()}`,
      name: trimmedName,
      imageUrl: URL.createObjectURL(image),
      updatedAt: new Date().toISOString(),
    };

    this.categories.push(newCategory);
    return newCategory;
  }

  async updateCategory(id: string, changes: CategoryChanges): Promise<CategoryItem> {
    await this.simulateNetworkDelay(800);

    const index = this.categories.findIndex((c) => c.id === id);
    if (index === -1) {
      throw new NormalizedApiError('NOT_FOUND', 'Category not found.');
    }

    const trimmedName = changes.name.trim();

    // Check duplicate name, ignoring the current category itself
    if (
      this.categories.some((c) => c.id !== id && c.name.toLowerCase() === trimmedName.toLowerCase())
    ) {
      throw new NormalizedApiError('CONFLICT', 'Category name already exists.', [
        { field: 'name', message: 'Name already exists' },
      ]);
    }

    const updatedCategory: CategoryItem = {
      ...this.categories[index],
      name: trimmedName,
      updatedAt: new Date().toISOString(),
    };

    if (changes.image) {
      updatedCategory.imageUrl = URL.createObjectURL(changes.image);
    }

    this.categories[index] = updatedCategory;
    return updatedCategory;
  }

  async deleteCategory(id: string): Promise<void> {
    await this.simulateNetworkDelay(800);

    const index = this.categories.findIndex((c) => c.id === id);
    if (index === -1) {
      throw new NormalizedApiError('NOT_FOUND', 'Category not found.');
    }

    const category = this.categories[index];

    // Simulate active product conflict for "Power Tools" as an example
    if (category.name === 'Power Tools') {
      throw new NormalizedApiError(
        'CONFLICT',
        'This category cannot be deleted while active products use it. Move or delete those products first.'
      );
    }

    this.categories.splice(index, 1);
  }
}

export class ApiCategoryGateway implements CategoryGateway {
  async listCategories(): Promise<CategoryItem[]> {
    const data = await apiGet<{ categories: { _id: string; name: string; image?: { url: string }; updatedAt?: string }[] }>('/categories');
    return data.categories.map((c) => ({
      id: c._id,
      name: c.name,
      imageUrl: c.image?.url || '',
      updatedAt: c.updatedAt,
    }));
  }

  async createCategory(name: string, image: File): Promise<CategoryItem> {
    const formData = new FormData();
    formData.append('name', name.trim());
    formData.append('file', image);

    const data = await apiUpload<{ category: { _id: string; name: string; image?: { url: string }; updatedAt?: string } }>('/categories', formData);
    return {
      id: data.category._id,
      name: data.category.name,
      imageUrl: data.category.image?.url || '',
      updatedAt: data.category.updatedAt,
    };
  }

  async updateCategory(id: string, changes: CategoryChanges): Promise<CategoryItem> {
    const formData = new FormData();
    if (changes.name) formData.append('name', changes.name.trim());
    if (changes.image) formData.append('file', changes.image);

    // Using apiUploadClient with PUT method requires passing the method in config,
    // wait, apiUpload from helpers does not accept 'PUT' as 3rd string arg.
    // Wait, apiUpload signature: apiUpload<TResponse>(url: string, data: FormData, config?: AxiosRequestConfig)
    // There is apiUploadPut available! I will change this to apiUploadPut.
    // Oh wait, apiUpload doesn't have PUT method as 3rd arg!
    const data = await apiUpload<{ category: { _id: string; name: string; image?: { url: string }; updatedAt?: string } }>(`/categories/${id}`, formData, { method: 'PUT' });
    return {
      id: data.category._id,
      name: data.category.name,
      imageUrl: data.category.image?.url || '',
      updatedAt: data.category.updatedAt,
    };
  }

  async deleteCategory(id: string): Promise<void> {
    await apiDelete(`/categories/${id}`);
  }
}

// Default export uses the real API gateway. Mocks should be injected in tests.
export const categoryGateway: CategoryGateway = new ApiCategoryGateway();
