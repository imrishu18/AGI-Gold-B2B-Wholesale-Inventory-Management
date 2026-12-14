import { BannerModel, type Banner } from "../models/Banner.model";
import { AppError } from "../utils/appError";
import { deleteFile, uploadSingleFile } from "./cloudinary.service";

const MAX_ACTIVE_BANNERS = 3;

const cleanupCloudinaryFile = async (publicId: string): Promise<void> => {
  try {
    await deleteFile(publicId);
  } catch {
    console.warn("Banner Cloudinary cleanup could not be completed");
  }
};

export const createBanner = async (
  file: Express.Multer.File,
  displayOrder?: number,
): Promise<Banner> => {
  const activeCount = await BannerModel.countDocuments({ isActive: true });
  if (activeCount >= MAX_ACTIVE_BANNERS) {
    throw new AppError(
      "Maximum 3 banners are allowed. Please delete or replace an existing banner.",
      409,
    );
  }

  const uploaded = await uploadSingleFile(file, "banner");
  try {
    return await BannerModel.create({
      image: { url: uploaded.url, publicId: uploaded.publicId },
      displayOrder,
      isActive: true,
    });
  } catch (error: unknown) {
    await cleanupCloudinaryFile(uploaded.publicId);
    throw error;
  }
};

export const getActiveBanners = async (): Promise<Banner[]> =>
  BannerModel.find({ isActive: true })
    .sort({ displayOrder: 1, createdAt: 1 })
    .lean();

export const replaceBanner = async (
  bannerId: string,
  file: Express.Multer.File,
  displayOrder?: number,
): Promise<Banner> => {
  const banner = await BannerModel.findOne({ _id: bannerId, isActive: true });
  if (!banner) {
    throw new AppError("Banner not found", 404);
  }

  const oldPublicId = banner.image.publicId;
  const uploaded = await uploadSingleFile(file, "banner");
  try {
    banner.image = { url: uploaded.url, publicId: uploaded.publicId };
    if (displayOrder !== undefined) {
      banner.displayOrder = displayOrder;
    }
    await banner.save();
  } catch (error: unknown) {
    await cleanupCloudinaryFile(uploaded.publicId);
    throw error;
  }

  await cleanupCloudinaryFile(oldPublicId);
  return banner;
};

export const deleteBanner = async (bannerId: string): Promise<void> => {
  const banner = await BannerModel.findOne({ _id: bannerId, isActive: true });
  if (!banner) {
    throw new AppError("Banner not found", 404);
  }

  const activeCount = await BannerModel.countDocuments({ isActive: true });
  if (activeCount <= 1) {
    throw new AppError("At least one banner must remain active.", 409);
  }

  banner.isActive = false;
  await banner.save();
  await cleanupCloudinaryFile(banner.image.publicId);
};
