# Aerial brand photos

Each Aerial brand page looks for photos in the Supabase Storage bucket `Media`.

Folder convention:

```
brand_images/<brand-slug>/
```

Brand slugs:

- `jlg`
- `genie`
- `mec`
- `skyjack`
- `haulotte`
- `niftylift`
- `lgmg`
- `jcb`

Example: `brand_images/jlg/jlg-1.jpg`

Put 3 or 4 photos in that folder. Use `.jpg`, `.jpeg`, `.png`, or `.webp`. The page shows up to 4 images and uses the brand name in the alt text.

If the folder is empty, missing, or the photos cannot be read, the gallery stays hidden.

The `Media` bucket is currently private, and the site's public key cannot list or open those files. Photos will stay hidden until that folder can be read by the public site.
