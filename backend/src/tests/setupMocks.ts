jest.mock("../services/cloudinary.service", () => ({
  uploadSingleFile: jest.fn(async (file: Express.Multer.File) => ({
    url: "https://mock.cloudinary.test/file.jpg",
    publicId: `TEST_AUTO_mock_${Date.now()}`,
    originalName: file.originalname,
    fileType: file.mimetype,
    size: file.size,
  })),
  uploadMultipleFiles: jest.fn(async (files: Express.Multer.File[]) =>
    files.map((file, index) => ({
      url: `https://mock.cloudinary.test/file-${index}.jpg`,
      publicId: `TEST_AUTO_mock_${Date.now()}_${index}`,
    })),
  ),
  deleteFile: jest.fn(async () => undefined),
}));

jest.mock("../services/email.service", () => ({
  sendPasswordResetOtpEmail: jest.fn(async () => undefined),
  sendChangeEmailOtpEmail: jest.fn(async () => undefined),
}));

jest.mock("../utils/generateOtp", () => ({
  generateOtp: jest.fn(() => "123456"),
}));
