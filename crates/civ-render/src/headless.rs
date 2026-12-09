//! Drawing without a window, for tests and screenshots.

use eframe::wgpu;

use crate::{Lamps, Quad, Renderer, camera::View};

const FORMAT: wgpu::TextureFormat = wgpu::TextureFormat::Rgba8Unorm;

/// A graphics device with nothing to show on.
#[derive(Debug)]
pub struct Headless {
    pub device: wgpu::Device,
    pub queue: wgpu::Queue,
    pub renderer: Renderer,
}

impl Headless {
    /// None if the machine has no usable graphics adapter, not even one that draws in software.
    pub fn new() -> Option<Self> {
        let instance = wgpu::Instance::new(wgpu::InstanceDescriptor::new_without_display_handle());
        let request = |force_fallback_adapter| {
            let options = wgpu::RequestAdapterOptions {
                force_fallback_adapter,
                ..Default::default()
            };

            pollster::block_on(instance.request_adapter(&options)).ok()
        };
        let adapter = request(false).or_else(|| request(true))?;
        let (device, queue) =
            pollster::block_on(adapter.request_device(&wgpu::DeviceDescriptor::default())).ok()?;
        let renderer = Renderer::new(&device, FORMAT);

        Some(Self {
            device,
            queue,
            renderer,
        })
    }

    /// What the window would show for a view: `view.size` pixels, four bytes each.
    pub fn render(&mut self, view: &View, quads: &[Quad]) -> Vec<u8> {
        let (width, height) = view.size;
        let size = wgpu::Extent3d {
            width,
            height,
            depth_or_array_layers: 1,
        };
        let screen = self.device.create_texture(&wgpu::TextureDescriptor {
            label: Some("screen"),
            size,
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: FORMAT,
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::COPY_SRC,
            view_formats: &[],
        });
        let stride = (width * 4).next_multiple_of(wgpu::COPY_BYTES_PER_ROW_ALIGNMENT);
        let buffer = self.device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("readback"),
            size: u64::from(stride * height),
            usage: wgpu::BufferUsages::COPY_DST | wgpu::BufferUsages::MAP_READ,
            mapped_at_creation: false,
        });
        let mut encoder = self
            .device
            .create_command_encoder(&wgpu::CommandEncoderDescriptor::default());

        self.renderer.draw(
            &self.device,
            &self.queue,
            &mut encoder,
            (view, (0, 0)),
            quads,
            &Lamps::default(),
        );

        {
            let target = screen.create_view(&wgpu::TextureViewDescriptor::default());
            let mut pass = encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: Some("screen"),
                color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                    view: &target,
                    depth_slice: None,
                    resolve_target: None,
                    ops: wgpu::Operations::default(),
                })],
                depth_stencil_attachment: None,
                timestamp_writes: None,
                occlusion_query_set: None,
                multiview_mask: None,
            });

            self.renderer.show(&mut pass);
        }

        encoder.copy_texture_to_buffer(
            screen.as_image_copy(),
            wgpu::TexelCopyBufferInfo {
                buffer: &buffer,
                layout: wgpu::TexelCopyBufferLayout {
                    offset: 0,
                    bytes_per_row: Some(stride),
                    rows_per_image: None,
                },
            },
            size,
        );
        self.queue.submit([encoder.finish()]);
        buffer.slice(..).map_async(wgpu::MapMode::Read, |result| {
            result.expect("the buffer was made readable");
        });
        self.device
            .poll(wgpu::PollType::wait_indefinitely())
            .expect("the device is still there");

        let data = buffer.slice(..).get_mapped_range().expect("mapping has finished");

        data.chunks(stride as usize)
            .flat_map(|row| &row[..width as usize * 4])
            .copied()
            .collect()
    }
}
